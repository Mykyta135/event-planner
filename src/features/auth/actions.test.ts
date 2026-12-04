import { CredentialsSignin, type Session } from 'next-auth';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteAccount, login, register } from '@/features/auth/actions';
import { TooManyLoginAttempts } from '@/features/auth/sign-in-limits';
import { db } from '@/server/db';
import { createTestUser, sessionFor } from '../../../tests/fixtures';

const { auth, signIn, signOut } = vi.hoisted(() => ({
  auth: vi.fn<() => Promise<Session | null>>(),
  signIn: vi.fn(),
  signOut: vi.fn(),
}));
vi.mock('@/server/auth', () => ({ auth, signIn, signOut, isGoogleEnabled: false }));
vi.mock('next/headers', () => ({
  headers: () => Promise.resolve(new Headers({ 'x-forwarded-for': '203.0.113.7' })),
}));

beforeEach(() => {
  auth.mockResolvedValue(null);
  signIn.mockReset();
  signOut.mockReset();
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
