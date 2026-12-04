import { describe, expect, it } from 'vitest';
import { findUnverifiedEmail, verifyEmail } from '@/features/auth/email-verification';
import { createAuthToken } from '@/server/auth-tokens';
import { db } from '@/server/db';
import { createTestUser } from '../../../tests/fixtures';

const DAY_MS = 24 * 60 * 60 * 1000;

async function verifyTokenFor(name: string) {
  const userId = await createTestUser(name);
  const rawToken = await createAuthToken({ userId, purpose: 'VERIFY_EMAIL', ttlMs: DAY_MS });
  return { userId, rawToken };
}

async function verifiedAt(userId: string) {
  const { emailVerifiedAt } = await db.user.findUniqueOrThrow({ where: { id: userId } });
  return emailVerifiedAt;
}

describe('verifyEmail', () => {
  it("marks the token's account verified and leaves other accounts alone", async () => {
    const { userId, rawToken } = await verifyTokenFor('Ann');
    const bobId = await createTestUser('Bob');

    expect(await verifyEmail(rawToken)).toBe(true);
    expect(await verifiedAt(userId)).toBeInstanceOf(Date);
    expect(await verifiedAt(bobId)).toBeNull();
  });

  it('refuses a link that was already used', async () => {
    const { rawToken } = await verifyTokenFor('Ann');
    await verifyEmail(rawToken);

    expect(await verifyEmail(rawToken)).toBe(false);
  });

  it('refuses an expired link and verifies nothing', async () => {
    const { userId, rawToken } = await verifyTokenFor('Ann');
    await db.authToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });

    expect(await verifyEmail(rawToken)).toBe(false);
    expect(await verifiedAt(userId)).toBeNull();
  });

  it('refuses a password-reset token', async () => {
    const userId = await createTestUser('Ann');
    const rawToken = await createAuthToken({ userId, purpose: 'RESET_PASSWORD', ttlMs: DAY_MS });

    expect(await verifyEmail(rawToken)).toBe(false);
    expect(await verifiedAt(userId)).toBeNull();
  });
});

describe('findUnverifiedEmail', () => {
  it("returns the account's email until it is verified", async () => {
    const { userId, rawToken } = await verifyTokenFor('Ann');

    expect(await findUnverifiedEmail(userId)).toBe('ann@example.com');
    await verifyEmail(rawToken);
    expect(await findUnverifiedEmail(userId)).toBeNull();
  });

  it('returns null for an account that no longer exists', async () => {
    const userId = await createTestUser('Ann');
    await db.user.delete({ where: { id: userId } });

    expect(await findUnverifiedEmail(userId)).toBeNull();
  });
});
