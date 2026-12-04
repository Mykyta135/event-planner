import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { consumeAuthToken, createAuthToken } from '@/server/auth-tokens';
import { db } from '@/server/db';
import { createTestUser } from '../../tests/fixtures';

const HOUR_MS = 60 * 60 * 1000;

async function resetTokenFor(name: string) {
  const userId = await createTestUser(name);
  const rawToken = await createAuthToken({ userId, purpose: 'RESET_PASSWORD', ttlMs: HOUR_MS });
  return { userId, rawToken };
}

describe('createAuthToken', () => {
  it('returns a random token and stores only its sha256', async () => {
    const { rawToken } = await resetTokenFor('Ann');

    const { tokenHash } = await db.authToken.findFirstOrThrow();
    expect(rawToken).toMatch(/^[\w-]{43}$/);
    expect(tokenHash).not.toBe(rawToken);
    expect(tokenHash).toBe(createHash('sha256').update(rawToken).digest('hex'));
  });

  it('replaces the previous token of the same purpose and keeps the others', async () => {
    const { userId, rawToken: firstToken } = await resetTokenFor('Ann');
    await createAuthToken({ userId, purpose: 'VERIFY_EMAIL', ttlMs: HOUR_MS });
    const secondToken = await createAuthToken({ userId, purpose: 'RESET_PASSWORD', ttlMs: HOUR_MS });

    expect(await consumeAuthToken(firstToken, 'RESET_PASSWORD')).toBeNull();
    expect(await consumeAuthToken(secondToken, 'RESET_PASSWORD')).toBe(userId);
    expect(await db.authToken.count({ where: { purpose: 'VERIFY_EMAIL' } })).toBe(1);
  });

  it('writes inside the transaction it is given', async () => {
    const userId = await createTestUser('Ann');

    await expect(
      db.$transaction(async (transaction) => {
        await createAuthToken({ userId, purpose: 'VERIFY_EMAIL', ttlMs: HOUR_MS }, transaction);
        throw new Error('roll back');
      }),
    ).rejects.toThrow('roll back');
    expect(await db.authToken.count()).toBe(0);
  });
});

describe('consumeAuthToken', () => {
  it("returns the token's user once and null after that", async () => {
    const { userId, rawToken } = await resetTokenFor('Ann');

    expect(await consumeAuthToken(rawToken, 'RESET_PASSWORD')).toBe(userId);
    expect(await consumeAuthToken(rawToken, 'RESET_PASSWORD')).toBeNull();
  });

  it('lets only one of two parallel uses through', async () => {
    const { userId, rawToken } = await resetTokenFor('Ann');

    const results = await Promise.all([
      consumeAuthToken(rawToken, 'RESET_PASSWORD'),
      consumeAuthToken(rawToken, 'RESET_PASSWORD'),
    ]);

    expect(results.filter((result) => result === userId)).toHaveLength(1);
  });

  it('refuses an expired token', async () => {
    const { rawToken } = await resetTokenFor('Ann');
    await db.authToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });

    expect(await consumeAuthToken(rawToken, 'RESET_PASSWORD')).toBeNull();
  });

  it('refuses a token issued for another purpose', async () => {
    const { rawToken } = await resetTokenFor('Ann');

    expect(await consumeAuthToken(rawToken, 'VERIFY_EMAIL')).toBeNull();
    expect(await consumeAuthToken(rawToken, 'RESET_PASSWORD')).not.toBeNull();
  });

  it('refuses unknown and malformed tokens', async () => {
    await resetTokenFor('Ann');

    expect(await consumeAuthToken('A'.repeat(43), 'RESET_PASSWORD')).toBeNull();
    expect(await consumeAuthToken('', 'RESET_PASSWORD')).toBeNull();
    expect(await consumeAuthToken('x'.repeat(10_000), 'RESET_PASSWORD')).toBeNull();
  });

  it('is gone with the account', async () => {
    const { userId, rawToken } = await resetTokenFor('Ann');
    await db.user.delete({ where: { id: userId } });

    expect(await consumeAuthToken(rawToken, 'RESET_PASSWORD')).toBeNull();
  });
});
