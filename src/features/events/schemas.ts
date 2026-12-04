import { Importance } from '@/generated/prisma/enums';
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
});

const END_AFTER_START = { path: ['endsAt'], message: 'End after the start' };

/**
 * What the dialog edits. An all-day event is one whole day, so its end is set from its date on
 * submit, and whatever the hidden end picker holds is not checked.
 */
export const eventFormSchema = eventFieldsSchema.refine(
  ({ startsAt, endsAt, isAllDay }) => isAllDay || endsAt === null || endsAt > startsAt,
  END_AFTER_START,
);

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

const eventInputSchema = withValidSchedule(eventFieldsSchema);

export const createEventInputSchema = eventInputSchema;

export const updateEventInputSchema = withValidSchedule(eventFieldsSchema.extend({ id: z.uuid() }));

/** A drag in the calendar changes only when the event happens. */
export const rescheduleEventInputSchema = withValidSchedule(
  eventFieldsSchema.pick({ startsAt: true, endsAt: true, isAllDay: true }).extend({ id: z.uuid() }),
);

export const deleteEventInputSchema = z.object({ id: z.uuid() });

export type EventFormValues = z.input<typeof eventFormSchema>;

export type EventInput = z.input<typeof eventInputSchema>;
