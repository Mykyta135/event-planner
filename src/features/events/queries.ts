import 'server-only';
import { type Prisma } from '@/generated/prisma/client';
import { db } from '@/server/db';
import { requireUserId } from '@/server/session';

export const eventSelect = {
  id: true,
  title: true,
  description: true,
  startsAt: true,
  importance: true,
} satisfies Prisma.EventSelect;

export type EventItem = Prisma.EventGetPayload<{ select: typeof eventSelect }>;

// The month is read in UTC, but the browser shows it in its own time zone and the grid shows up to
// six days of the neighbouring months. A week either side covers both.
const RANGE_PADDING_DAYS = 7;
// A month is bounded by dates, not by count; this stops one account from pulling an unbounded list.
const MAX_EVENTS_IN_RANGE = 500;

/** The signed-in user's events around a `yyyy-MM` month, oldest first. */
export async function listEventsAroundMonth(month: string): Promise<EventItem[]> {
  const userId = await requireUserId();
  const from = new Date(`${month}-01T00:00:00Z`);
  from.setUTCDate(from.getUTCDate() - RANGE_PADDING_DAYS);
  const to = new Date(`${month}-01T00:00:00Z`);
  to.setUTCMonth(to.getUTCMonth() + 1, 1 + RANGE_PADDING_DAYS);

  return db.event.findMany({
    where: { userId, startsAt: { gte: from, lt: to } },
    orderBy: { startsAt: 'asc' },
    take: MAX_EVENTS_IN_RANGE,
    select: eventSelect,
  });
}
