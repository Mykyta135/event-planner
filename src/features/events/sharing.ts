import 'server-only';
import { TRPCError } from '@trpc/server';
import { cache } from 'react';
import { MAX_SHARES_PER_EVENT } from '@/features/events/sharing-schemas';
import type { Prisma } from '@/generated/prisma/client';
import { db } from '@/server/db';

/**
 * The user's email once verified, else null. Shares follow the address, so an account that hasn't
 * proved it owns the address (anyone can register with someone else's) must not see them. Cached
 * per request: a page's reads share one lookup.
 */
export const verifiedEmailOf = cache(async (userId: string): Promise<string | null> => {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { email: true, emailVerifiedAt: true },
  });
  return user?.emailVerifiedAt ? user.email : null;
});

/**
 * The events the user may read: their own, and those shared with their verified email. Writes
 * never use this; they keep filtering by owner, so a recipient's edit finds no event.
 */
export async function visibleEvents(userId: string): Promise<Prisma.EventWhereInput> {
  const email = await verifiedEmailOf(userId);
  return email ? { OR: [{ userId }, { shares: { some: { email } } }] } : { userId };
}

/** Event `eventId` and, when it repeats, every other event of its series. */
export function eventAndItsSeries(eventId: string): Prisma.EventWhereInput {
  return { OR: [{ id: eventId }, { series: { events: { some: { id: eventId } } } }] };
}

/** The emails that every event matching `events` is shared with. */
export async function emailsSharedWithAll(
  tx: Prisma.TransactionClient,
  events: Prisma.EventWhereInput,
): Promise<string[]> {
  const [eventCount, sharesByEmail] = await Promise.all([
    tx.event.count({ where: events }),
    tx.eventShare.groupBy({ by: ['email'], where: { event: events }, _count: { _all: true } }),
  ]);
  return sharesByEmail.filter((group) => group._count._all === eventCount).map((group) => group.email);
}

/**
 * Shares every event matching `events` with each email; pairs that already exist are kept as they
 * are. False when no event matches. Refused, so the transaction rolls back, when an event would go
 * over the limit; shares added in parallel can overshoot it by a few, as the event cap can.
 */
export async function shareEvents(
  tx: Prisma.TransactionClient,
  events: Prisma.EventWhereInput,
  emails: string[],
): Promise<boolean> {
  const eventIds = (await tx.event.findMany({ where: events, select: { id: true } })).map(({ id }) => id);
  if (eventIds.length === 0) return false;
  await tx.eventShare.createMany({
    data: eventIds.flatMap((eventId) => emails.map((email) => ({ eventId, email }))),
    skipDuplicates: true,
  });
  const sharesPerEvent = await tx.eventShare.groupBy({
    by: ['eventId'],
    where: { eventId: { in: eventIds } },
    _count: { _all: true },
  });
  if (sharesPerEvent.some((group) => group._count._all > MAX_SHARES_PER_EVENT)) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: `An event can be shared with up to ${MAX_SHARES_PER_EVENT} people. Remove someone first.`,
    });
  }
  return true;
}
