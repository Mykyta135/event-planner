import { CredentialsSignin } from 'next-auth';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { login, register } from '@/features/auth/actions';
import { db } from '@/server/db';

const { signIn } = vi.hoisted(() => ({ signIn: vi.fn() }));
vi.mock('@/server/auth', () => ({
  auth: vi.fn().mockResolvedValue(null),
  signIn,
  signOut: vi.fn(),
  isGoogleEnabled: false,
}));

beforeEach(() => {
  signIn.mockReset();
});

const ann = { name: 'Ann', email: 'ann@example.com', password: 'correct horse' };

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

  it('ignores a callback path that leaves the site', async () => {
    await register({ ...ann, callbackPath: '//evil.example.com' });

    expect(signIn).toHaveBeenCalledWith('credentials', expect.objectContaining({ redirectTo: '/calendar' }));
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

  it('sends the user back to the page they came from', async () => {
    await login({ email: ann.email, password: ann.password, callbackPath: '/events?q=gym' });

    expect(signIn).toHaveBeenCalledWith(
      'credentials',
      expect.objectContaining({ redirectTo: '/events?q=gym' }),
    );
  });
});
