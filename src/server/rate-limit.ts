import 'server-only';
import { createHash } from 'node:crypto';
import { db } from '@/server/db';

export type RateLimit = {
  /** What is limited and for whom, e.g. `['login', email, ip]`. */
  key: string[];
  max: number;
  windowMs: number;
};

/** An attempt that passed its limits. Forgiving it removes it from the count. */
export type Attempt = { forgive: () => Promise<void> };

// Longer than any window, so the cleanup never removes a hit that still counts.
const HIT_RETENTION_MS = 24 * 60 * 60 * 1000;

function hashKey(key: string[]): string {
  return createHash('sha256').update(key.join('\n')).digest('hex');
}

/**
 * The client's IP. Vercel overwrites `x-forwarded-for` with the address it saw, so a client
 * can't choose its own; without the header (local dev) every client shares one bucket.
 */
export function clientIp(headers: Headers): string {
  return headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}

/**
 * Counts one attempt against every limit, in Postgres so that all serverless instances share
 * the count. Returns null, and counts nothing, when any limit is used up: a blocked client gets
 * in again once its window has passed, however often it retries.
 *
 * The hits are written before they are counted, so attempts sent in parallel see each other and
 * can't pass the check together.
 */
export async function recordAttempt(limits: RateLimit[]): Promise<Attempt | null> {
  const now = Date.now();
  await db.rateLimitHit.deleteMany({ where: { createdAt: { lt: new Date(now - HIT_RETENTION_MS) } } });

  const hits = await db.rateLimitHit.createManyAndReturn({
    data: limits.map((limit) => ({ key: hashKey(limit.key), createdAt: new Date(now) })),
    select: { id: true },
  });
  const removeHits = async () => {
    await db.rateLimitHit.deleteMany({ where: { id: { in: hits.map((hit) => hit.id) } } });
  };

  const exceeded = await Promise.all(
    limits.map(async ({ key, max, windowMs }) => {
      const count = await db.rateLimitHit.count({
        where: { key: hashKey(key), createdAt: { gt: new Date(now - windowMs) } },
      });
      return count > max;
    }),
  );
  if (exceeded.includes(true)) {
    await removeHits();
    return null;
  }
  return { forgive: removeHits };
}
