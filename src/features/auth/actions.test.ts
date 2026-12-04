import { CredentialsSignin, type Session } from 'next-auth';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteAccount, login, register, resendVerificationEmail } from '@/features/auth/actions';
import { verifyEmail } from '@/features/auth/email-verification';
import { TooManyLoginAttempts } from '@/features/auth/sign-in-limits';
import { db } from '@/server/db';
import type { EmailMessage } from '@/server/email';
import { createTestUser, sessionFor } from '../../../tests/fixtures';

const { auth, signIn, signOut, sendEmail, emailSettings } = vi.hoisted(() => ({
  auth: vi.fn<() => Promise<Session | null>>(),
  signIn: vi.fn(),
  signOut: vi.fn(),
  sendEmail: vi.fn<(message: EmailMessage) => Promise<void>>(),
  emailSettings: { isEnabled: true },
}));
vi.mock('@/server/auth', () => ({ auth, signIn, signOut, isGoogleEnabled: false }));
vi.mock('next/headers', () => ({
  headers: () => Promise.resolve(new Headers({ 'x-forwarded-for': '203.0.113.7' })),
}));
vi.mock('@/server/email', () => ({
  get isEmailEnabled() {
    return emailSettings.isEnabled;
  },
  sendEmail,
  appUrl: (path: string) => `https://planner.example.com${path}`,
}));

beforeEach(() => {
  auth.mockResolvedValue(null);
  signIn.mockReset();
  signOut.mockReset();
  sendEmail.mockReset().mockResolvedValue();
  emailSettings.isEnabled = true;
});

const ann = { name: 'Ann', email: 'ann@example.com', password: 'correct horse' };

/** The raw token in the verify link of the last email sent. */
function lastVerifyToken(): string | undefined {
  const text = sendEmail.mock.lastCall?.[0].text ?? '';
  return /https:\/\/planner\.example\.com\/verify-email\?token=([\w-]+)/.exec(text)?.[1];
}

describe('register', () => {
  it('creates the account and signs in to the calendar', async () => {
    const response = await register({ ...ann, email: '  Ann@Example.com ' });

    expect(response).toEqual({ result: { data: undefined } });
    expect(await db.user.findUnique({ where: { email: ann.email } })).toMatchObject({ name: 'Ann' });
    expect(signIn).toHaveBeenCalledWith('credentials', {
      email: ann.email,
      password: ann.password,
      redirectTo: '/calendar',
    });
  });

  it('returns CONFLICT for an email that is taken, in any letter case', async () => {
    await register(ann);
    signIn.mockClear();

    const response = await register({ ...ann, email: 'ANN@example.com' });

    expect(response).toMatchObject({
      error: { message: 'An account with this email already exists', data: { code: 'CONFLICT' } },
    });
    expect(await db.user.count()).toBe(1);
    expect(signIn).not.toHaveBeenCalled();
  });

  it('returns BAD_REQUEST for a short password and creates nothing', async () => {
    const response = await register({ ...ann, password: 'short' });

    expect(response).toMatchObject({ error: { data: { code: 'BAD_REQUEST' } } });
    expect(await db.user.count()).toBe(0);
  });

  it('returns TOO_MANY_REQUESTS for the 6th registration in an hour from one IP', async () => {
    for (let index = 0; index < 5; index += 1) await register({ ...ann, email: `ann${index}@example.com` });

    const response = await register(ann);

    expect(response).toMatchObject({
      error: {
        message: 'Too many attempts. Try again in a few minutes.',
        data: { code: 'TOO_MANY_REQUESTS' },
      },
    });
    expect(await db.user.count()).toBe(5);
  });

  it('ignores a callback path that leaves the site', async () => {
    await register({ ...ann, callbackPath: '//evil.example.com' });

    expect(signIn).toHaveBeenCalledWith('credentials', expect.objectContaining({ redirectTo: '/calendar' }));
  });

  it('emails a link that verifies the new account', async () => {
    await register(ann);

    expect(sendEmail).toHaveBeenCalledOnce();
    expect(sendEmail.mock.lastCall?.[0].to).toBe(ann.email);
    const token = lastVerifyToken();
    expect(token).toBeDefined();
    expect(await db.authToken.count({ where: { purpose: 'VERIFY_EMAIL' } })).toBe(1);

    expect(await verifyEmail(token ?? '')).toBe(true);
    const user = await db.user.findUniqueOrThrow({ where: { email: ann.email } });
    expect(user.emailVerifiedAt).toBeInstanceOf(Date);
  });

  it('still signs in when the email fails to send, and logs no address', async () => {
    sendEmail.mockRejectedValue(new Error('Resend refused the email with status 500'));
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await register(ann);

    expect(response).toEqual({ result: { data: undefined } });
    expect(signIn).toHaveBeenCalledOnce();
    expect(JSON.stringify(consoleError.mock.calls.map(String))).not.toContain(ann.email);
    consoleError.mockRestore();
  });

  it('sends nothing when email is not configured', async () => {
    emailSettings.isEnabled = false;

    await register(ann);

    expect(sendEmail).not.toHaveBeenCalled();
    expect(await db.authToken.count()).toBe(0);
  });
});

describe('resendVerificationEmail', () => {
  let annId: string;

  beforeEach(async () => {
    annId = await createTestUser('Ann');
    auth.mockResolvedValue(sessionFor(annId));
  });

  it('emails a new link and retires the old one', async () => {
    await resendVerificationEmail();
    const firstToken = lastVerifyToken();

    const response = await resendVerificationEmail();

    expect(response).toEqual({ result: { data: undefined } });
    expect(sendEmail).toHaveBeenCalledTimes(2);
    expect(sendEmail.mock.lastCall?.[0].to).toBe('ann@example.com');
    expect(await verifyEmail(firstToken ?? '')).toBe(false);
    expect(await verifyEmail(lastVerifyToken() ?? '')).toBe(true);
  });

  it('returns TOO_MANY_REQUESTS for the 4th link in an hour', async () => {
    for (let index = 0; index < 3; index += 1) await resendVerificationEmail();

    const response = await resendVerificationEmail();

    expect(response).toMatchObject({ error: { data: { code: 'TOO_MANY_REQUESTS' } } });
    expect(sendEmail).toHaveBeenCalledTimes(3);
  });

  it('sends nothing to an account that is already verified', async () => {
    await db.user.update({ where: { id: annId }, data: { emailVerifiedAt: new Date() } });

    const response = await resendVerificationEmail();

    expect(response).toEqual({ result: { data: undefined } });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('returns UNAUTHORIZED without a session and sends nothing', async () => {
    auth.mockResolvedValue(null);

    const response = await resendVerificationEmail();

    expect(response).toMatchObject({ error: { data: { code: 'UNAUTHORIZED' } } });
    expect(sendEmail).not.toHaveBeenCalled();
  });
});

describe('login', () => {
  it('returns UNAUTHORIZED with one message when the credentials are rejected', async () => {
    signIn.mockRejectedValue(new CredentialsSignin());

    const response = await login({ email: ann.email, password: 'wrong password' });

    expect(response).toMatchObject({
      error: { message: 'Wrong email or password', data: { code: 'UNAUTHORIZED' } },
    });
  });

  it('returns TOO_MANY_REQUESTS when the sign-in limit is used up', async () => {
    signIn.mockRejectedValue(new TooManyLoginAttempts());

    const response = await login({ email: ann.email, password: ann.password });

    expect(response).toMatchObject({
      error: {
        message: 'Too many attempts. Try again in a few minutes.',
        data: { code: 'TOO_MANY_REQUESTS' },
      },
    });
  });

  it('sends the user back to the page they came from', async () => {
    await login({ email: ann.email, password: ann.password, callbackPath: '/events?q=gym' });

    expect(signIn).toHaveBeenCalledWith(
      'credentials',
      expect.objectContaining({ redirectTo: '/events?q=gym' }),
    );
  });
});

describe('deleteAccount', () => {
  const event = { title: 'Dentist', startsAt: new Date('2026-12-10T09:30:00Z') };
  let annId: string;
  let bobId: string;

  beforeEach(async () => {
    annId = await createTestUser('Ann');
    bobId = await createTestUser('Bob');
    await db.event.createMany({
      data: [
        { ...event, userId: annId },
        { ...event, userId: bobId },
      ],
    });
    auth.mockResolvedValue(sessionFor(annId));
  });

  it("removes the user and their events, keeps other users' data and signs out", async () => {
    const response = await deleteAccount({ email: ' ANN@example.com ' });

    expect(response).toEqual({ result: { data: undefined } });
    expect(await db.user.findMany({ select: { id: true } })).toEqual([{ id: bobId }]);
    expect(await db.event.findMany({ select: { userId: true } })).toEqual([{ userId: bobId }]);
    expect(signOut).toHaveBeenCalledWith({ redirectTo: '/login' });
  });

  it("returns BAD_REQUEST and deletes nothing when the email isn't the user's own", async () => {
    const response = await deleteAccount({ email: 'bob@example.com' });

    expect(response).toMatchObject({
      error: { message: "The email doesn't match your account", data: { code: 'BAD_REQUEST' } },
    });
    expect(await db.user.count()).toBe(2);
    expect(await db.event.count()).toBe(2);
    expect(signOut).not.toHaveBeenCalled();
  });

  it('returns UNAUTHORIZED without a session and deletes nothing', async () => {
    auth.mockResolvedValue(null);

    const response = await deleteAccount({ email: 'ann@example.com' });

    expect(response).toMatchObject({ error: { data: { code: 'UNAUTHORIZED' } } });
    expect(await db.user.count()).toBe(2);
  });
});
