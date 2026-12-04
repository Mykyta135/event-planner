import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { type Prisma } from '@/generated/prisma/client';
import type { AuthTokenPurpose } from '@/generated/prisma/enums';
import { db } from '@/server/db';

const TOKEN_BYTES = 32;
// 32 bytes in base64url without padding. Anything else can't be ours, so it is refused before hashing.
const RAW_TOKEN_PATTERN = /^[\w-]{43}$/;

/** The shared client, or the transaction the token must be written in. */
type DbClient = Prisma.TransactionClient;

function hashToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

/**
 * Issues a single-use token and returns it raw, for the emailed link; only its sha256 is stored.
 * Any earlier token of the same purpose for this user is deleted, so only the latest link works and
 * the table holds at most one row per user and purpose.
 */
export async function createAuthToken(
  { userId, purpose, ttlMs }: { userId: string; purpose: AuthTokenPurpose; ttlMs: number },
  client: DbClient = db,
): Promise<string> {
  const rawToken = randomBytes(TOKEN_BYTES).toString('base64url');
  await client.authToken.deleteMany({ where: { userId, purpose } });
  await client.authToken.create({
    data: { userId, purpose, tokenHash: hashToken(rawToken), expiresAt: new Date(Date.now() + ttlMs) },
  });
  return rawToken;
}

/**
 * Marks the token used and returns its user, or null when it is unknown, expired, already used or
 * issued for another purpose; the caller can't tell these apart. One conditional update does both,
 * so two requests with the same token can't both get through.
 */
export async function consumeAuthToken(
  rawToken: string,
  purpose: AuthTokenPurpose,
  client: DbClient = db,
): Promise<string | null> {
  if (!RAW_TOKEN_PATTERN.test(rawToken)) return null;

  const now = new Date();
  const [token] = await client.authToken.updateManyAndReturn({
    where: { tokenHash: hashToken(rawToken), purpose, usedAt: null, expiresAt: { gt: now } },
    data: { usedAt: now },
    select: { userId: true },
  });
  return token?.userId ?? null;
}
