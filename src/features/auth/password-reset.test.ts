import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetPasswordWithToken, sendPasswordResetLink } from '@/features/auth/password-reset';
import { createUser, findUserByCredentials, isSessionValid, upsertGoogleUser } from '@/features/auth/users';
import { db } from '@/server/db';
import type { EmailMessage } from '@/server/email';

const { sendEmail } = vi.hoisted(() => ({ sendEmail: vi.fn<(message: EmailMessage) => Promise<void>>() }));
vi.mock('@/server/email', () => ({
  isEmailEnabled: true,
  sendEmail,
  appUrl: (path: string) => `https://planner.example.com${path}`,
}));

const ann = { name: 'Ann', email: 'ann@example.com', password: 'correct horse' };
const newPassword = 'battery staple';

beforeEach(() => {
  sendEmail.mockReset().mockResolvedValue();
});

/** Sends Ann a reset link and returns the token from the emailed URL. */
async function emailedToken(): Promise<string> {
  await sendPasswordResetLink(ann.email);
  const text = sendEmail.mock.calls[0]?.[0].text ?? '';
  const token = /reset-password\?token=([\w-]+)/.exec(text)?.[1];
  if (!token) throw new Error('No reset link in the email');
  return token;
}

describe('sendPasswordResetLink', () => {
  it('emails a link on APP_URL to an account with a password', async () => {
    await createUser(ann);

    await emailedToken();

    expect(sendEmail).toHaveBeenCalledOnce();
    const message = sendEmail.mock.calls[0]?.[0];
    expect(message?.to).toBe(ann.email);
    expect(message?.text).toContain('https://planner.example.com/reset-password?token=');
  });

  it('sends nothing and stores nothing for an unknown email', async () => {
    await sendPasswordResetLink('nobody@example.com');

    expect(sendEmail).not.toHaveBeenCalled();
    expect(await db.authToken.count()).toBe(0);
  });

  it('sends nothing to an account created through Google', async () => {
    await upsertGoogleUser({ name: 'Ann', email: ann.email, image: null, emailVerifiedAt: new Date() });

    await sendPasswordResetLink(ann.email);

    expect(sendEmail).not.toHaveBeenCalled();
    expect(await db.authToken.count()).toBe(0);
  });
});

describe('resetPasswordWithToken', () => {
  beforeEach(async () => {
    await createUser(ann);
  });

  it('sets the new password and drops the old one', async () => {
    const token = await emailedToken();

    expect(await resetPasswordWithToken({ token, password: newPassword })).toBe(true);
    expect(await findUserByCredentials(ann.email, newPassword)).not.toBeNull();
    expect(await findUserByCredentials(ann.email, ann.password)).toBeNull();
  });

  it('works only once', async () => {
    const token = await emailedToken();
    await resetPasswordWithToken({ token, password: newPassword });

    expect(await resetPasswordWithToken({ token, password: 'attacker password' })).toBe(false);
    expect(await findUserByCredentials(ann.email, newPassword)).not.toBeNull();
  });

  it('refuses an expired link and keeps the password', async () => {
    const token = await emailedToken();
    await db.authToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });

    expect(await resetPasswordWithToken({ token, password: newPassword })).toBe(false);
    expect(await findUserByCredentials(ann.email, ann.password)).not.toBeNull();
  });

  it('ends the sessions issued before the reset and keeps later ones', async () => {
    const { id } = await db.user.findUniqueOrThrow({ where: { email: ann.email } });
    const nowSeconds = () => Math.floor(Date.now() / 1000);
    const earlierSession = nowSeconds() - 60;
    const token = await emailedToken();

    await resetPasswordWithToken({ token, password: newPassword });

    expect(await isSessionValid(id, earlierSession)).toBe(false);
    expect(await isSessionValid(id, nowSeconds())).toBe(true);
  });

  it('verifies an unverified email, since the link reached its inbox', async () => {
    const token = await emailedToken();

    await resetPasswordWithToken({ token, password: newPassword });

    const { emailVerifiedAt } = await db.user.findUniqueOrThrow({ where: { email: ann.email } });
    expect(emailVerifiedAt).toBeInstanceOf(Date);
  });

  it('keeps the first verification time of an account already verified', async () => {
    const firstVerifiedAt = new Date('2026-01-01T00:00:00Z');
    await db.user.update({ where: { email: ann.email }, data: { emailVerifiedAt: firstVerifiedAt } });
    const token = await emailedToken();

    await resetPasswordWithToken({ token, password: newPassword });

    const { emailVerifiedAt } = await db.user.findUniqueOrThrow({ where: { email: ann.email } });
    expect(emailVerifiedAt).toEqual(firstVerifiedAt);
  });

  it('verifies nothing when the link is refused', async () => {
    const token = await emailedToken();
    await db.authToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });

    await resetPasswordWithToken({ token, password: newPassword });

    const { emailVerifiedAt } = await db.user.findUniqueOrThrow({ where: { email: ann.email } });
    expect(emailVerifiedAt).toBeNull();
  });
});
