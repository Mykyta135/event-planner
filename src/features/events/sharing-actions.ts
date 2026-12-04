'use server';

import { TRPCError } from '@trpc/server';
import { revalidatePath } from 'next/cache';
import { eventAndItsSeries, shareEvents, verifiedEmailOf } from '@/features/events/sharing';
import {
  listEventSharesInputSchema,
  removeSharedEventInputSchema,
  shareEventInputSchema,
  unshareEventInputSchema,
} from '@/features/events/sharing-schemas';
import type { Prisma } from '@/generated/prisma/client';
import { db } from '@/server/db';
import { recordAttempt } from '@/server/rate-limit';
import { createAction, protectedProcedure } from '@/server/trpc';

// Sharing stays owner-only like every write: another user's event, also one shared with them,
// answers NOT_FOUND.
function eventNotFound(): TRPCError {
  return new TRPCError({ code: 'NOT_FOUND', message: 'Event not found' });
}

/** The owner's events a share change applies to: `eventId` alone or with its whole series. */
function ownEventsInScope(
  userId: string,
  eventId: string,
  scope: 'event' | 'series',
): Prisma.EventWhereInput {
  return { userId, ...(scope === 'series' ? eventAndItsSeries(eventId) : { id: eventId }) };
}

/** The emails event `eventId` of the user is shared with, oldest first. */
async function sharesOf(userId: string, eventId: string): Promise<string[]> {
  const event = await db.event.findUnique({
    where: { id: eventId, userId },
    select: { shares: { select: { email: true }, orderBy: { createdAt: 'asc' } } },
  });
  if (!event) throw eventNotFound();
  return event.shares.map((share) => share.email);
}

/**
 * Shares the event, or its whole series, read-only with whoever verifies `email`, and returns the
 * event's shares. The answer is the same whether the email has an account, so it can't be used to
 * find out who is registered; and nothing is sent to the address.
 */
export const shareEvent = createAction(
  protectedProcedure
    .input(shareEventInputSchema)
    .mutation(async ({ ctx, input: { eventId, email, scope } }) => {
      // Each share opens events to an address; the limit keeps one account from handing out many.
      const attempt = await recordAttempt([
        { key: ['share-event', ctx.userId], max: 30, windowMs: 60 * 60 * 1000 },
      ]);
      if (!attempt) {
        throw new TRPCError({
          code: 'TOO_MANY_REQUESTS',
          message: 'You can share 30 times an hour. Try again later.',
        });
      }
      const owner = await db.user.findUnique({ where: { id: ctx.userId }, select: { email: true } });
      if (owner?.email === email) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'This is your own email' });
      }

      await db.$transaction(async (tx) => {
        if (!(await shareEvents(tx, ownEventsInScope(ctx.userId, eventId, scope), [email]))) {
          throw eventNotFound();
        }
      });
      return sharesOf(ctx.userId, eventId);
    }),
);

/** Stops sharing the event, or its whole series, with `email`; returns the event's shares. */
export const unshareEvent = createAction(
  protectedProcedure
    .input(unshareEventInputSchema)
    .mutation(async ({ ctx, input: { eventId, email, scope } }) => {
      // Read first: it answers NOT_FOUND for another user's event, where the delete would match nothing.
      const shares = await sharesOf(ctx.userId, eventId);
      await db.eventShare.deleteMany({
        where: { email, event: ownEventsInScope(ctx.userId, eventId, scope) },
      });
      return shares.filter((shared) => shared !== email);
    }),
);

/** The emails the user's event is shared with, for the share dialog. */
export const listEventShares = createAction(
  protectedProcedure
    .input(listEventSharesInputSchema)
    .query(async ({ ctx, input }) => sharesOf(ctx.userId, input.eventId)),
);

/** Removes an event shared with the user from their calendar, for them alone; the owner's stays. */
export const removeSharedEvent = createAction(
  protectedProcedure.input(removeSharedEventInputSchema).mutation(async ({ ctx, input }) => {
    const email = await verifiedEmailOf(ctx.userId);
    if (!email) throw eventNotFound();
    const { count } = await db.eventShare.deleteMany({ where: { eventId: input.eventId, email } });
    if (count === 0) throw eventNotFound();
    revalidatePath('/calendar');
    revalidatePath('/events');
  }),
);
