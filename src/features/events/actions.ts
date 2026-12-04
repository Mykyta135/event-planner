'use server';

import { TRPCError } from '@trpc/server';
import { revalidatePath } from 'next/cache';
import { eventSelect } from '@/features/events/queries';
import {
  createEventInputSchema,
  deleteEventInputSchema,
  MAX_EVENTS_PER_USER,
  rescheduleEventInputSchema,
  updateEventInputSchema,
} from '@/features/events/schemas';
import { db } from '@/server/db';
import { isRecordNotFound } from '@/server/prisma-errors';
import { createAction, protectedProcedure } from '@/server/trpc';

// Every write is scoped by `userId` from the session in the `where`, so another user's id matches
// no row (P2025) and reads as NOT_FOUND: whether the event exists is not revealed.
function rethrowAsNotFound(error: unknown): never {
  if (isRecordNotFound(error)) throw new TRPCError({ code: 'NOT_FOUND', message: 'Event not found' });
  throw error;
}

function refreshEventViews() {
  revalidatePath('/calendar');
  revalidatePath('/events');
}

export const createEvent = createAction(
  protectedProcedure.input(createEventInputSchema).mutation(async ({ ctx, input }) => {
    // Concurrent requests can pass the count together and overshoot by a few, which a storage cap
    // can tolerate; making it exact would need a lock on every create.
    if ((await db.event.count({ where: { userId: ctx.userId } })) >= MAX_EVENTS_PER_USER) {
      throw new TRPCError({
        code: 'FORBIDDEN',
        message: `You can keep up to ${MAX_EVENTS_PER_USER} events. Delete some to add more.`,
      });
    }
    const event = await db.event.create({
      data: { ...input, description: input.description || null, userId: ctx.userId },
      select: eventSelect,
    });
    refreshEventViews();
    return event;
  }),
);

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

export const deleteEvent = createAction(
  protectedProcedure.input(deleteEventInputSchema).mutation(async ({ ctx, input }) => {
    await db.event
      .delete({ where: { id: input.id, userId: ctx.userId }, select: { id: true } })
      .catch(rethrowAsNotFound);
    refreshEventViews();
  }),
);
