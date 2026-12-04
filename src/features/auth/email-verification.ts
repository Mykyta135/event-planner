import 'server-only';
import { consumeAuthToken, createAuthToken } from '@/server/auth-tokens';
import { db } from '@/server/db';
import { appUrl, sendEmail } from '@/server/email';
import { recordAttempt } from '@/server/rate-limit';

const VERIFY_LINK_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Emails a link that verifies the account's address. Only the latest link works: issuing one
 * retires the previous. The text carries no user-supplied name, so a crafted one can't turn our
 * email into a phishing message.
 */
export async function sendVerificationEmail(user: { id: string; email: string }): Promise<void> {
  const rawToken = await createAuthToken({
    userId: user.id,
    purpose: 'VERIFY_EMAIL',
    ttlMs: VERIFY_LINK_TTL_MS,
  });
  await sendEmail({
    to: user.email,
    subject: 'Verify your email for Event Planner',
    text: [
      'Open this link within 24 hours to verify your email for Event Planner:',
      '',
      appUrl(`/verify-email?token=${rawToken}`),
      '',
      "If you didn't create an account, ignore this email.",
    ].join('\n'),
  });
}

/**
 * Marks the account of the link verified. False when the link is unknown, expired or already used.
 * One transaction, so a failed update doesn't use up the link.
 */
export async function verifyEmail(rawToken: string): Promise<boolean> {
  return db.$transaction(async (transaction) => {
    const userId = await consumeAuthToken(rawToken, 'VERIFY_EMAIL', transaction);
    if (!userId) return false;
    await transaction.user.update({ where: { id: userId }, data: { emailVerifiedAt: new Date() } });
    return true;
  });
}

/** The account's email while it is unverified; null once verified or when the account is gone. */
export async function findUnverifiedEmail(userId: string): Promise<string | null> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { email: true, emailVerifiedAt: true },
  });
  return user && !user.emailVerifiedAt ? user.email : null;
}

/**
 * Counts a resend; false once the account has asked for 3 links in an hour. The address may not be
 * the user's own until verified, so this also caps how much mail anyone can aim at it.
 */
export async function isVerificationResendAllowed(userId: string): Promise<boolean> {
  const limit = { key: ['verify-email', userId], max: 3, windowMs: 60 * 60 * 1000 };
  return (await recordAttempt([limit])) !== null;
}
