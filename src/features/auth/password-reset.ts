import 'server-only';
import { hash } from '@node-rs/argon2';
import { consumeAuthToken, createAuthToken } from '@/server/auth-tokens';
import { db } from '@/server/db';
import { appUrl, sendEmail } from '@/server/email';

const RESET_LINK_TTL_MINUTES = 30;

/**
 * Emails a reset link when the email belongs to an account with a password. For an unknown email
 * or a Google-only account it does nothing; the caller answers the same either way.
 */
export async function sendPasswordResetLink(email: string): Promise<void> {
  const user = await db.user.findUnique({ where: { email }, select: { id: true, passwordHash: true } });
  if (!user?.passwordHash) return;

  const token = await createAuthToken({
    userId: user.id,
    purpose: 'RESET_PASSWORD',
    ttlMs: RESET_LINK_TTL_MINUTES * 60 * 1000,
  });
  const link = appUrl(`/reset-password?${new URLSearchParams({ token })}`);
  await sendEmail({
    to: email,
    subject: 'Reset your Event Planner password',
    text: [
      'Someone asked to reset the password of your Event Planner account.',
      `Open this link within ${RESET_LINK_TTL_MINUTES} minutes to choose a new one:`,
      link,
      'If it wasn’t you, ignore this email: your password stays the same.',
    ].join('\n\n'),
  });
}

/**
 * Sets a new password with a reset token; false when the token is unknown, used or expired.
 * The token is spent and the password changed in one transaction, so neither happens without the
 * other. The password is hashed only after the token holds, so a bogus token costs no argon2 run.
 */
export async function resetPasswordWithToken(input: { token: string; password: string }): Promise<boolean> {
  return db.$transaction(async (transaction) => {
    const userId = await consumeAuthToken(input.token, 'RESET_PASSWORD', transaction);
    if (!userId) return false;

    const now = new Date();
    await transaction.user.update({
      where: { id: userId },
      data: { passwordHash: await hash(input.password), passwordChangedAt: now },
      select: { id: true },
    });
    // The link reached the inbox, which proves the address as well as a verification link would.
    await transaction.user.updateMany({
      where: { id: userId, emailVerifiedAt: null },
      data: { emailVerifiedAt: now },
    });
    return true;
  });
}
