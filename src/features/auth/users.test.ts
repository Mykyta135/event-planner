import { describe, expect, it } from 'vitest';
import {
  createUser,
  deleteUser,
  findUserByCredentials,
  hasPasswordAccount,
  isSessionValid,
  upsertGoogleUser,
} from '@/features/auth/users';
import { db } from '@/server/db';

const ann = { name: 'Ann', email: 'ann@example.com', password: 'correct horse' };

describe('findUserByCredentials', () => {
  it('returns the session user without the password hash for the right password', async () => {
    const created = await createUser(ann);

    const user = await findUserByCredentials(ann.email, ann.password);

    expect(user).toEqual({ id: created.id, name: 'Ann', email: ann.email, image: null });
  });

  it('stores an argon2id hash, never the password', async () => {
    await createUser(ann);

    const { passwordHash } = await db.user.findUniqueOrThrow({ where: { email: ann.email } });

    expect(passwordHash).toMatch(/^\$argon2id\$/);
    expect(passwordHash).not.toContain(ann.password);
  });

  it('returns null for a wrong password', async () => {
    await createUser(ann);

    expect(await findUserByCredentials(ann.email, 'wrong password')).toBeNull();
  });

  it('returns null for an unknown email', async () => {
    expect(await findUserByCredentials('nobody@example.com', ann.password)).toBeNull();
  });

  it('returns null for an account created through Google', async () => {
    await upsertGoogleUser({ name: 'Ann', email: ann.email, image: null });

    expect(await findUserByCredentials(ann.email, '')).toBeNull();
  });
});

describe('upsertGoogleUser', () => {
  it('signs a returning Google user into their account', async () => {
    const created = await upsertGoogleUser({ name: 'Ann', email: ann.email, image: null });

    const user = await upsertGoogleUser({ name: 'Ann G.', email: ann.email, image: null });

    expect(user.id).toBe(created.id);
    expect(user.name).toBe('Ann');
    expect(await db.user.count()).toBe(1);
  });
});

describe('isSessionValid', () => {
  const issuedAt = Math.floor(Date.now() / 1000);

  it('is true for an account and false once it is deleted', async () => {
    const { id, email } = await createUser(ann);

    expect(await isSessionValid(id, issuedAt)).toBe(true);
    await deleteUser({ id, email });
    expect(await isSessionValid(id, issuedAt)).toBe(false);
  });

  it('is false for a token issued before the password changed, but not for one being issued now', async () => {
    const { id } = await createUser(ann);
    await db.user.update({ where: { id }, data: { passwordChangedAt: new Date((issuedAt + 60) * 1000) } });

    expect(await isSessionValid(id, issuedAt)).toBe(false);
    expect(await isSessionValid(id, undefined)).toBe(true);
  });
});

describe('hasPasswordAccount', () => {
  it('is true for an account registered with a password', async () => {
    await createUser(ann);

    expect(await hasPasswordAccount(ann.email)).toBe(true);
  });

  it('is false for a Google account and for an unknown email', async () => {
    await upsertGoogleUser({ name: 'Ann', email: ann.email, image: null });

    expect(await hasPasswordAccount(ann.email)).toBe(false);
    expect(await hasPasswordAccount('nobody@example.com')).toBe(false);
  });
});
