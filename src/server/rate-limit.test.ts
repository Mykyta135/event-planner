import { describe, expect, it } from 'vitest';
import { db } from '@/server/db';
import { clientIp, recordAttempt } from '@/server/rate-limit';

const MINUTE_MS = 60 * 1000;
const loginLimit = { key: ['login', 'ann@example.com', '203.0.113.7'], max: 3, windowMs: 15 * MINUTE_MS };

async function attemptTimes(times: number, limit = loginLimit) {
  const attempts = [];
  for (let index = 0; index < times; index += 1) attempts.push(await recordAttempt([limit]));
  return attempts;
}

describe('recordAttempt', () => {
  it('allows attempts up to the limit and refuses the next one', async () => {
    const attempts = await attemptTimes(4);

    expect(attempts.map((attempt) => attempt !== null)).toEqual([true, true, true, false]);
  });

  it('counts each key on its own', async () => {
    await attemptTimes(3);

    expect(
      await recordAttempt([{ ...loginLimit, key: ['login', 'ann@example.com', '198.51.100.2'] }]),
    ).not.toBeNull();
  });

  it('refuses when any of the limits is used up, and then counts nothing', async () => {
    const perIp = { key: ['login', '203.0.113.7'], max: 10, windowMs: 15 * MINUTE_MS };
    await attemptTimes(3);

    expect(await recordAttempt([loginLimit, perIp])).toBeNull();
    expect(await db.rateLimitHit.count()).toBe(3);
  });

  it('does not count a forgiven attempt', async () => {
    for (const attempt of await attemptTimes(3)) await attempt?.forgive();

    expect(await recordAttempt([loginLimit])).not.toBeNull();
  });

  it('lets attempts in again once the window has passed, and deletes hits older than a day', async () => {
    const now = Date.now();
    await attemptTimes(3);
    await db.rateLimitHit.updateMany({ data: { createdAt: new Date(now - 16 * MINUTE_MS) } });
    await db.rateLimitHit.create({
      data: { key: 'f'.repeat(64), createdAt: new Date(now - 25 * 60 * MINUTE_MS) },
    });

    expect(await recordAttempt([loginLimit])).not.toBeNull();
    expect(await db.rateLimitHit.count({ where: { key: 'f'.repeat(64) } })).toBe(0);
  });

  it('stores only hashes of the key', async () => {
    await recordAttempt([loginLimit]);

    const { key } = await db.rateLimitHit.findFirstOrThrow();
    expect(key).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('clientIp', () => {
  it('takes the first address of x-forwarded-for', () => {
    expect(clientIp(new Headers({ 'x-forwarded-for': '203.0.113.7, 10.0.0.1' }))).toBe('203.0.113.7');
  });

  it('falls back to one shared value without the header', () => {
    expect(clientIp(new Headers())).toBe('unknown');
  });
});
