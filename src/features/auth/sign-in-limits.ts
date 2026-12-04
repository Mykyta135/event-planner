import 'server-only';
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

/** Counts a registration from this IP; false once it has made 5 in an hour. */
export async function isRegistrationAllowed(ip: string): Promise<boolean> {
  return (await recordAttempt([{ key: ['register', ip], max: 5, windowMs: 60 * MINUTE_MS }])) !== null;
}
