import 'server-only';
import { TRPCError } from '@trpc/server';
import { CredentialsSignin } from 'next-auth';
import { findUserByCredentials, type SessionUser } from '@/features/auth/users';
import { recordAttempt } from '@/server/rate-limit';

const MINUTE_MS = 60 * 1000;

/** Thrown from `authorize`; Auth.js rethrows it to the login action as it is. */
export class TooManyLoginAttempts extends CredentialsSignin {
  override code = 'rate_limited';
}

/**
 * Checks a password while counting failures. Per email and IP, an attacker guessing one
 * account is stopped without locking its owner out from their own network; per IP, one client
 * can't try a password against many accounts. A successful sign-in is not counted.
 */
export async function verifyCredentialsWithLimit(credentials: {
  email: string;
  password: string;
  ip: string;
}): Promise<SessionUser | null> {
  const { email, password, ip } = credentials;
  const attempt = await recordAttempt([
    { key: ['login', email, ip], max: 5, windowMs: 15 * MINUTE_MS },
    { key: ['login', ip], max: 30, windowMs: 15 * MINUTE_MS },
  ]);
  if (!attempt) throw new TooManyLoginAttempts();

  const user = await findUserByCredentials(email, password);
  if (user) await attempt.forgive();
  return user;
}

/** The answer of every auth action refused by a limit. */
export function tooManyAttemptsError(): TRPCError {
  return new TRPCError({
    code: 'TOO_MANY_REQUESTS',
    message: 'Too many attempts. Try again in a few minutes.',
  });
}

/**
 * Counts a password reset request. Per email and IP, one client can't flood an inbox; per IP, it
 * can't walk through many addresses. Never per email alone, or anyone could block a user's reset.
 */
export async function isPasswordResetAllowed(email: string, ip: string): Promise<boolean> {
  const attempt = await recordAttempt([
    { key: ['forgot-password', email, ip], max: 3, windowMs: 60 * MINUTE_MS },
    { key: ['forgot-password', ip], max: 5, windowMs: 60 * MINUTE_MS },
  ]);
  return attempt !== null;
}

/** Counts a registration from this IP; false once it has made 5 in an hour. */
export async function isRegistrationAllowed(ip: string): Promise<boolean> {
  return (await recordAttempt([{ key: ['register', ip], max: 5, windowMs: 60 * MINUTE_MS }])) !== null;
}
