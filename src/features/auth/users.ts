import 'server-only';
import { hash, verify } from '@node-rs/argon2';
import { type Prisma } from '@/generated/prisma/client';
import { db } from '@/server/db';

// Everything a session may carry; passwordHash is deliberately absent.
const sessionUserSelect = {
  id: true,
  name: true,
  email: true,
  image: true,
} satisfies Prisma.UserSelect;

export type SessionUser = Prisma.UserGetPayload<{ select: typeof sessionUserSelect }>;

// A real argon2id hash (default parameters) of a throwaway string. Unknown emails and Google-only
// accounts are verified against it, so the response time doesn't reveal which emails exist.
const TIMING_EQUALISER_HASH =
  '$argon2id$v=19$m=19456,t=2,p=1$LdxGg45XO4XPshh0Rwh+iw$TVyM9MOgxgweYT2ZgtXl/KR0wDoDPGmOcP72ZDGUTpo';

export async function findUserByCredentials(email: string, password: string): Promise<SessionUser | null> {
  const user = await db.user.findUnique({
    where: { email },
    select: { ...sessionUserSelect, passwordHash: true },
  });
  const isPasswordValid = await verify(user?.passwordHash ?? TIMING_EQUALISER_HASH, password);
  if (!user?.passwordHash || !isPasswordValid) return null;

  return { id: user.id, name: user.name, email: user.email, image: user.image };
}

/** Throws Prisma P2002 when the email is taken; the caller turns it into CONFLICT. */
export async function createUser(input: {
  name: string;
  email: string;
  password: string;
}): Promise<SessionUser> {
  return db.user.create({
    data: { name: input.name, email: input.email, passwordHash: await hash(input.password) },
    select: sessionUserSelect,
  });
}

/**
 * Deletes the account only if the email is its own, in one statement; the foreign key cascades
 * to its events. Returns false when nothing matched.
 */
export async function deleteUser(user: { id: string; email: string }): Promise<boolean> {
  const { count } = await db.user.deleteMany({ where: { id: user.id, email: user.email } });
  return count === 1;
}

/**
 * Whether a session JWT still holds: its account exists and the password hasn't been reset since
 * the token was issued. `issuedAt` is the JWT's `iat` in seconds; it is missing only while the
 * token is being created at sign-in.
 */
export async function isSessionValid(id: string, issuedAt: number | undefined): Promise<boolean> {
  const user = await db.user.findUnique({ where: { id }, select: { passwordChangedAt: true } });
  if (!user) return false;
  if (!user.passwordChangedAt || issuedAt === undefined) return true;
  // `iat` has whole seconds, so the change is rounded down too: a sign-in right after a reset
  // must not count as before it.
  return issuedAt >= Math.floor(user.passwordChangedAt.getTime() / 1000);
}

/**
 * True when the email belongs to a password account whose owner hasn't verified it. Anyone can
 * register any address, so such an account may have been created by someone else, waiting for the
 * address's owner: Google must not sign in to it.
 */
export async function isUnverifiedPasswordAccount(email: string): Promise<boolean> {
  const user = await db.user.findUnique({
    where: { email },
    select: { passwordHash: true, emailVerifiedAt: true },
  });
  return Boolean(user?.passwordHash && !user.emailVerifiedAt);
}

/**
 * Called only for emails Google has verified and that have no unverified password account, so an
 * existing account with the email is this person's: their earlier Google sign-in, or a password
 * account they verified, which Google then signs in to as well.
 */
export async function upsertGoogleUser(profile: {
  email: string;
  name: string;
  image: string | null;
  emailVerifiedAt: Date | null;
}): Promise<SessionUser> {
  return db.user.upsert({
    where: { email: profile.email },
    create: profile,
    update: {},
    select: sessionUserSelect,
  });
}
