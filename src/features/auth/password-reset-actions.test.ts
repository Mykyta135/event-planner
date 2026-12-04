import { beforeEach, describe, expect, it, vi } from 'vitest';
import { requestPasswordReset, resetPassword } from '@/features/auth/password-reset-actions';
import { createUser, findUserByCredentials, upsertGoogleUser } from '@/features/auth/users';
import { createAuthToken } from '@/server/auth-tokens';
import type { EmailMessage } from '@/server/email';

const { emailState, sendEmail, afterTasks } = vi.hoisted(() => {
  const tasks: Promise<unknown>[] = [];
  return {
    emailState: { isEnabled: true },
    sendEmail: vi.fn<(message: EmailMessage) => Promise<void>>(),
    afterTasks: tasks,
  };
});
vi.mock('@/server/auth', () => ({ auth: () => Promise.resolve(null) }));
vi.mock('@/server/email', () => ({
  get isEmailEnabled() {
    return emailState.isEnabled;
  },
  sendEmail,
  appUrl: (path: string) => `https://planner.example.com${path}`,
}));
vi.mock('next/headers', () => ({
  headers: () => Promise.resolve(new Headers({ 'x-forwarded-for': '203.0.113.7' })),
}));
// Runs the deferred work at once; the tests await it before checking what was sent.
vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  after: (task: () => Promise<unknown>) => {
    afterTasks.push(task());
  },
}));

async function requestAndSettle(email: string) {
  const response = await requestPasswordReset({ email });
  await Promise.all(afterTasks.splice(0));
  return response;
}

const ann = { name: 'Ann', email: 'ann@example.com', password: 'correct horse' };
const tooManyAttempts = {
  error: { message: 'Too many attempts. Try again in a few minutes.', data: { code: 'TOO_MANY_REQUESTS' } },
};

beforeEach(() => {
  emailState.isEnabled = true;
  sendEmail.mockReset().mockResolvedValue();
  afterTasks.length = 0;
});

describe('requestPasswordReset', () => {
  it('answers the same for an account, an unknown email and a Google-only account', async () => {
    await createUser(ann);
    await upsertGoogleUser({
      name: 'Bob',
      email: 'bob@example.com',
      image: null,
      emailVerifiedAt: new Date(),
    });

    const responses = [
      await requestAndSettle(' ANN@example.com '),
      await requestAndSettle('nobody@example.com'),
      await requestAndSettle('bob@example.com'),
    ];

    expect(responses).toEqual(Array(3).fill({ result: { data: undefined } }));
    expect(sendEmail).toHaveBeenCalledOnce();
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: ann.email }));
  });

  it('refuses the 4th request for one email from one IP, and the 6th from one IP', async () => {
    for (let index = 0; index < 3; index += 1) await requestAndSettle(ann.email);
    expect(await requestAndSettle(ann.email)).toMatchObject(tooManyAttempts);

    // The refused request isn't counted: 3 so far from this IP.
    expect(await requestAndSettle('bob@example.com')).toMatchObject({ result: {} });
    expect(await requestAndSettle('carol@example.com')).toMatchObject({ result: {} });
    expect(await requestAndSettle('dave@example.com')).toMatchObject(tooManyAttempts);
  });

  it('returns NOT_FOUND when email is not configured', async () => {
    emailState.isEnabled = false;

    expect(await requestAndSettle(ann.email)).toMatchObject({ error: { data: { code: 'NOT_FOUND' } } });
    expect(sendEmail).not.toHaveBeenCalled();
  });
});

describe('resetPassword', () => {
  const newPassword = 'battery staple';

  it('sets the new password with a valid token', async () => {
    const { id } = await createUser(ann);
    const token = await createAuthToken({ userId: id, purpose: 'RESET_PASSWORD', ttlMs: 60_000 });

    expect(await resetPassword({ token, password: newPassword })).toEqual({ result: { data: undefined } });
    expect(await findUserByCredentials(ann.email, newPassword)).not.toBeNull();
  });

  it('returns BAD_REQUEST for an unknown or used token', async () => {
    expect(await resetPassword({ token: 'A'.repeat(43), password: newPassword })).toMatchObject({
      error: { message: 'This link is invalid or has expired', data: { code: 'BAD_REQUEST' } },
    });
  });

  it('returns BAD_REQUEST for a password shorter than registration allows', async () => {
    const { id } = await createUser(ann);
    const token = await createAuthToken({ userId: id, purpose: 'RESET_PASSWORD', ttlMs: 60_000 });

    expect(await resetPassword({ token, password: 'short' })).toMatchObject({
      error: { data: { code: 'BAD_REQUEST' } },
    });
    expect(await findUserByCredentials(ann.email, ann.password)).not.toBeNull();
  });

  it('returns NOT_FOUND when email is not configured', async () => {
    emailState.isEnabled = false;

    expect(await resetPassword({ token: 'A'.repeat(43), password: newPassword })).toMatchObject({
      error: { data: { code: 'NOT_FOUND' } },
    });
  });
});
