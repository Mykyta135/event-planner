import 'server-only';
import { addDays, calendarPeriod, type CalendarView } from '@/features/events/calendar-period';
import type { EventFilters, EventPeriod } from '@/features/events/search-params';
import { type Prisma } from '@/generated/prisma/client';
import { db } from '@/server/db';
import { requireUserId } from '@/server/session';

export const eventSelect = {
  id: true,
  title: true,
  description: true,
  startsAt: true,
  endsAt: true,
  isAllDay: true,
  importance: true,
  remindBefore: true,
  // The rule the dialog shows; null for an event that doesn't repeat.
  series: { select: { frequency: true, interval: true, until: true } },
} satisfies Prisma.EventSelect;

export type EventItem = Prisma.EventGetPayload<{ select: typeof eventSelect }>;

// The period is read in UTC, but the browser shows it in its own time zone: a day either side covers
// any offset. The month grid also shows up to six days of the neighbouring months, so it takes a week.
const RANGE_PADDING_DAYS: Record<CalendarView, number> = { month: 7, week: 1, day: 1 };
// A period is bounded by dates, not by count; this stops one account from pulling an unbounded list.
const MAX_EVENTS_IN_RANGE = 500;

export const EVENTS_PER_PAGE = 20;

// Prisma passes `contains` to LIKE as is, so `%` and `_` would act as wildcards. Backslash is
// Postgres's default LIKE escape character.
function escapeLikePattern(text: string): string {
  return text.replace(/[\\%_]/g, '\\$&');
}

/** Events whose end (or start, when there is no end) is at or after `moment`. */
function endingAtOrAfter(moment: Date): Prisma.EventWhereInput {
  return { OR: [{ endsAt: { gte: moment } }, { endsAt: null, startsAt: { gte: moment } }] };
}

/** Events whose end (or start, when there is no end) is before `moment`. */
function endedBefore(moment: Date): Prisma.EventWhereInput {
  return { OR: [{ endsAt: { lt: moment } }, { endsAt: null, startsAt: { lt: moment } }] };
}

function matchingFilters({ q, importance }: EventFilters): Prisma.EventWhereInput {
  const keyword = escapeLikePattern(q.trim());
  return {
    ...(keyword && {
      OR: [
        { title: { contains: keyword, mode: 'insensitive' } },
        { description: { contains: keyword, mode: 'insensitive' } },
      ],
    }),
    ...(importance.length > 0 && { importance: { in: importance } }),
  };
}

/**
 * The signed-in user's events that match the filters, oldest first, around the month, week or day
 * that the calendar shows for `day` (`yyyy-MM-dd`).
 */
export async function listEventsInRange(
  view: CalendarView,
  day: string,
  filters: EventFilters,
): Promise<EventItem[]> {
  const userId = await requireUserId();
  const { start, end } = calendarPeriod(view, day);
  const from = addDays(start, -RANGE_PADDING_DAYS[view]);
  const to = addDays(end, RANGE_PADDING_DAYS[view]);

  return db.event.findMany({
    // Overlaps the range: starts before it ends and ends after it starts. AND, because both this and
    // the keyword filter are ORs.
    where: { userId, startsAt: { lt: to }, AND: [endingAtOrAfter(from), matchingFilters(filters)] },
    orderBy: { startsAt: 'asc' },
    take: MAX_EVENTS_IN_RANGE,
    select: eventSelect,
  });
}

type EventsPageRequest = EventFilters & { period: EventPeriod; page: number };

export type EventsPage = { events: EventItem[]; page: number; pageCount: number };

/**
 * One page of the signed-in user's upcoming (soonest first) or past (latest first) events that
 * match the filters. A page outside the range, from an old link or a hand-edited URL, is clamped.
 */
export async function listEventsPage({ period, page, ...filters }: EventsPageRequest): Promise<EventsPage> {
  const userId = await requireUserId();
  const now = new Date();
  // An event that has started but not ended is still upcoming, at the top of the list.
  const where: Prisma.EventWhereInput = {
    userId,
    AND: [period === 'upcoming' ? endingAtOrAfter(now) : endedBefore(now), matchingFilters(filters)],
  };

  const pageCount = Math.ceil((await db.event.count({ where })) / EVENTS_PER_PAGE);
  const currentPage = Math.max(1, Math.min(page, pageCount));
  if (pageCount === 0) return { events: [], page: currentPage, pageCount };

  const events = await db.event.findMany({
    where,
    orderBy: { startsAt: period === 'upcoming' ? 'asc' : 'desc' },
    skip: (currentPage - 1) * EVENTS_PER_PAGE,
    take: EVENTS_PER_PAGE,
    select: eventSelect,
  });
  return { events, page: currentPage, pageCount };
}
