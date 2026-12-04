import { format, isValid } from 'date-fns';
import { isCalendarDay } from '@/features/events/calendar-period';
import {
  browserTimeZone,
  isTimeZone,
  MAX_OCCURRENCES,
  MAX_REPEAT_INTERVAL,
  occurrencesOf,
  type RecurrenceRule,
} from '@/features/events/recurrence';
import { REMINDER_OPTIONS } from '@/features/events/reminders';
import { Frequency, Importance } from '@/generated/prisma/enums';
import { z } from '@/lib/zod';

export const SEARCH_QUERY_MAX_LENGTH = 100;

/** Far above real use; it stops one account from filling the database. */
export const MAX_EVENTS_PER_USER = 1000;

const eventFieldsSchema = z.object({
  title: z.string().trim().min(1, 'Enter a title').max(120, 'Use at most 120 characters'),
  description: z.string().trim().max(2000, 'Use at most 2000 characters'),
  startsAt: z.date({ error: 'Pick a date and time' }),
  endsAt: z.date().nullable(),
  isAllDay: z.boolean(),
  importance: z.enum(Importance),
  remindBefore: z.literal(REMINDER_OPTIONS).nullable(),
});

const END_AFTER_START = { path: ['endsAt'], message: 'End after the start' };

const repeatIntervalSchema = z.int().min(1).max(MAX_REPEAT_INTERVAL);

const recurrenceSchema = z.object({
  frequency: z.enum(Frequency),
  interval: repeatIntervalSchema,
  until: z.iso.date('Pick the last day'),
  timeZone: z.string().max(64).refine(isTimeZone, 'Unknown time zone'),
});

/** Why `rule` can't repeat an event that starts at `startsAt`, or null when it can. */
export function seriesLengthProblem(startsAt: Date, rule: RecurrenceRule): string | null {
  const { length } = occurrencesOf({ startsAt, endsAt: null }, rule);
  if (length === 0) return 'Pick a day on or after the start';
  if (length > MAX_OCCURRENCES) return `A series has at most ${MAX_OCCURRENCES} events. Pick an earlier day.`;
  return null;
}

export const NO_REPEAT = 'NEVER';

/**
 * What the dialog edits. An all-day event is one whole day, so its end is set from its date on
 * submit, and whatever the hidden end picker holds is not checked. The series is counted in the
 * browser's time zone, the one the dialog sends.
 */
export const eventFormSchema = eventFieldsSchema
  .extend({
    repeats: z.union([z.literal(NO_REPEAT), z.enum(Frequency)]),
    interval: repeatIntervalSchema,
    // The picker's value as is, also a half-typed one: only a repeating event needs it to be a day.
    until: z.instanceof(Date).nullable(),
  })
  .refine(
    ({ startsAt, endsAt, isAllDay }) => isAllDay || endsAt === null || endsAt > startsAt,
    END_AFTER_START,
  )
  .superRefine(({ startsAt, repeats, interval, until }, context) => {
    if (repeats === NO_REPEAT) return;
    const problem =
      until && isValid(until)
        ? seriesLengthProblem(startsAt, {
            frequency: repeats,
            interval,
            until: format(until, 'yyyy-MM-dd'),
            timeZone: browserTimeZone(),
          })
        : 'Pick the last day';
    if (problem) context.addIssue({ code: 'custom', path: ['until'], message: problem });
  });

type Schedule = { startsAt: Date; endsAt: Date | null; isAllDay: boolean };

/** What is stored: an end, when there is one, is after the start, and every all-day event has one. */
function withValidSchedule<T extends z.ZodType<Schedule>>(schema: T): T {
  return schema
    .refine(({ startsAt, endsAt }) => endsAt === null || endsAt > startsAt, END_AFTER_START)
    .refine(({ isAllDay, endsAt }) => !isAllDay || endsAt !== null, {
      path: ['endsAt'],
      message: 'An all-day event needs an end',
    });
}

type Repeated = { startsAt: Date; recurrence: RecurrenceRule | null };

/** A series has its first event on its start and no more than `MAX_OCCURRENCES`. */
function withValidRecurrence<T extends z.ZodType<Repeated>>(schema: T): T {
  return schema.superRefine(({ startsAt, recurrence }, context) => {
    // A bad time zone or day is already reported by its own field, and would throw here.
    if (!recurrence || !isTimeZone(recurrence.timeZone) || !isCalendarDay(recurrence.until)) return;
    const problem = seriesLengthProblem(startsAt, recurrence);
    if (problem) context.addIssue({ code: 'custom', path: ['recurrence', 'until'], message: problem });
  });
}

/** One event, or the first of a series when `recurrence` is set. */
const eventInputSchema = withValidRecurrence(
  withValidSchedule(eventFieldsSchema.extend({ recurrence: recurrenceSchema.nullable() })),
);

export const createEventInputSchema = eventInputSchema;

/** Edits one event only, also when it belongs to a series. */
export const updateEventInputSchema = withValidSchedule(eventFieldsSchema.extend({ id: z.uuid() }));

/**
 * Replaces the series of event `id` (or the event alone) with these fields and rule. A null rule
 * leaves just the edited event.
 */
export const updateEventSeriesInputSchema = withValidRecurrence(
  withValidSchedule(eventFieldsSchema.extend({ id: z.uuid(), recurrence: recurrenceSchema.nullable() })),
);

/** A drag in the calendar changes only when the event happens. */
export const rescheduleEventInputSchema = withValidSchedule(
  eventFieldsSchema.pick({ startsAt: true, endsAt: true, isAllDay: true }).extend({ id: z.uuid() }),
);

export const deleteEventInputSchema = z.object({ id: z.uuid() });

/** A series is deleted through any of its events. */
export const deleteEventSeriesInputSchema = deleteEventInputSchema;

export type EventFormValues = z.input<typeof eventFormSchema>;

export type EventInput = z.input<typeof eventInputSchema>;
