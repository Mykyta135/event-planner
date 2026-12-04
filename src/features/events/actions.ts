'use server';

import { TRPCError } from '@trpc/server';
import { revalidatePath } from 'next/cache';
import { eventSelect } from '@/features/events/queries';
import {
  type Occurrence,
  occurrencesOf,
  type RecurrenceRule,
  shiftedFirstOccurrence,
} from '@/features/events/recurrence';
import {
  createEventInputSchema,
  deleteEventInputSchema,
  deleteEventSeriesInputSchema,
  MAX_EVENTS_PER_USER,
  rescheduleEventInputSchema,
  seriesLengthProblem,
  updateEventInputSchema,
  updateEventSeriesInputSchema,
} from '@/features/events/schemas';
import type { Prisma } from '@/generated/prisma/client';
import type { z } from '@/lib/zod';
import { db } from '@/server/db';
import { isRecordNotFound } from '@/server/prisma-errors';
import { createAction, protectedProcedure } from '@/server/trpc';

type EventFields = Omit<z.output<typeof updateEventInputSchema>, 'id'>;

function eventNotFound(): TRPCError {
  return new TRPCError({ code: 'NOT_FOUND', message: 'Event not found' });
}

// Every write is scoped by `userId` from the session in the `where`, so another user's id matches
// no row (P2025) and reads as NOT_FOUND: whether the event exists is not revealed.
function rethrowAsNotFound(error: unknown): never {
  if (isRecordNotFound(error)) throw eventNotFound();
  throw error;
}

function refreshEventViews() {
  revalidatePath('/calendar');
  revalidatePath('/events');
}

// Concurrent requests can pass the count together and overshoot by a few, which a storage cap can
// tolerate; making it exact would need a lock on every create.
async function assertRoomForEvents(tx: Prisma.TransactionClient, userId: string, adding: number) {
  if ((await tx.event.count({ where: { userId } })) + adding > MAX_EVENTS_PER_USER) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: `You can keep up to ${MAX_EVENTS_PER_USER} events. Delete some to add more.`,
    });
  }
}

function createSingleEvent(tx: Prisma.TransactionClient, userId: string, fields: EventFields) {
  return tx.event.create({
    data: { ...fields, description: fields.description || null, userId },
    select: eventSelect,
  });
}

/**
 * Stores one event per occurrence of `rule`, the first at `first`. The only place a series is made,
 * so every field of the event is copied to each occurrence. Returns the first event.
 */
async function createSeries(
  tx: Prisma.TransactionClient,
  userId: string,
  fields: EventFields,
  first: Occurrence,
  rule: RecurrenceRule,
) {
  // The input is already checked from its own start; an edited series counts from its first event.
  const problem = seriesLengthProblem(first.startsAt, rule);
  if (problem) throw new TRPCError({ code: 'BAD_REQUEST', message: problem });
  const occurrences = occurrencesOf(first, rule);
  await assertRoomForEvents(tx, userId, occurrences.length);

  const series = await tx.eventSeries.create({
    data: { ...rule, userId, startsAt: first.startsAt, until: new Date(`${rule.until}T00:00:00Z`) },
    select: { id: true },
  });
  const [firstEvent] = await tx.event.createManyAndReturn({
    data: occurrences.map((occurrence) => ({
      ...fields,
      ...occurrence,
      description: fields.description || null,
      userId,
      seriesId: series.id,
    })),
    select: eventSelect,
  });
  return firstEvent;
}

export const createEvent = createAction(
  protectedProcedure
    .input(createEventInputSchema)
    .mutation(async ({ ctx, input: { recurrence, ...fields } }) => {
      const event = await db.$transaction(async (tx) => {
        if (recurrence) return createSeries(tx, ctx.userId, fields, fields, recurrence);
        await assertRoomForEvents(tx, ctx.userId, 1);
        return createSingleEvent(tx, ctx.userId, fields);
      });
      refreshEventViews();
      return event;
    }),
);

/** Edits one event; in a series, the others stay as they are. */
export const updateEvent = createAction(
  protectedProcedure.input(updateEventInputSchema).mutation(async ({ ctx, input: { id, ...fields } }) => {
    const event = await db.event
      .update({
        where: { id, userId: ctx.userId },
        data: { ...fields, description: fields.description || null },
        select: eventSelect,
      })
      .catch(rethrowAsNotFound);
    refreshEventViews();
    return event;
  }),
);

/**
 * Edits every event in the series of event `id`. The series is generated again rather than updated
 * row by row: a new rule changes which days it has anyway, and one path keeps every event equal.
 * Single-event edits and deletions in it are undone. A lone event becomes a series; a null rule
 * leaves only the edited event.
 */
export const updateEventSeries = createAction(
  protectedProcedure
    .input(updateEventSeriesInputSchema)
    .mutation(async ({ ctx, input: { id, recurrence, ...fields } }) => {
      const event = await db.$transaction(async (tx) => {
        const edited = await tx.event.findUnique({
          where: { id, userId: ctx.userId },
          select: { startsAt: true, series: { select: { id: true, startsAt: true } } },
        });
        if (!edited) throw eventNotFound();

        if (edited.series) {
          await tx.eventSeries.delete({ where: { id: edited.series.id, userId: ctx.userId } });
        } else {
          await tx.event.delete({ where: { id, userId: ctx.userId } });
        }
        if (!recurrence) return createSingleEvent(tx, ctx.userId, fields);

        // Moving one event of a series by a day moves the whole series by a day.
        const first = edited.series
          ? shiftedFirstOccurrence(edited.series.startsAt, edited.startsAt, fields, recurrence.timeZone)
          : fields;
        return createSeries(tx, ctx.userId, fields, first, recurrence);
      });
      refreshEventViews();
      return event;
    }),
);

export const rescheduleEvent = createAction(
  protectedProcedure
    .input(rescheduleEventInputSchema)
    .mutation(async ({ ctx, input: { id, ...schedule } }) => {
      const event = await db.event
        .update({ where: { id, userId: ctx.userId }, data: schedule, select: eventSelect })
        .catch(rethrowAsNotFound);
      refreshEventViews();
      return event;
    }),
);

/** Deletes one event; in a series, the others stay. */
export const deleteEvent = createAction(
  protectedProcedure.input(deleteEventInputSchema).mutation(async ({ ctx, input }) => {
    await db
      .$transaction(async (tx) => {
        const { seriesId } = await tx.event.delete({
          where: { id: input.id, userId: ctx.userId },
          select: { seriesId: true },
        });
        // A series with no events left can't be reached from the UI again.
        if (seriesId) {
          await tx.eventSeries.deleteMany({
            where: { id: seriesId, userId: ctx.userId, events: { none: {} } },
          });
        }
      })
      .catch(rethrowAsNotFound);
    refreshEventViews();
  }),
);

/** Deletes the series that event `id` belongs to, with all its events. */
export const deleteEventSeries = createAction(
  protectedProcedure.input(deleteEventSeriesInputSchema).mutation(async ({ ctx, input }) => {
    const { count } = await db.eventSeries.deleteMany({
      where: { userId: ctx.userId, events: { some: { id: input.id } } },
    });
    if (count === 0) throw eventNotFound();
    refreshEventViews();
  }),
);
