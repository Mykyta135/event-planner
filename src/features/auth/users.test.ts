import { describe, expect, it } from 'vitest';
import {
  createUser,
  deleteUser,
  findUserByCredentials,
  isSessionValid,
  isUnverifiedPasswordAccount,
  upsertGoogleUser,
} from '@/features/auth/users';
import { db } from '@/server/db';

const ann = { name: 'Ann', email: 'ann@example.com', password: 'correct horse' };
const annFromGoogle = { name: 'Ann', email: ann.email, image: null, emailVerifiedAt: new Date() };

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
    await upsertGoogleUser(annFromGoogle);

    expect(await findUserByCredentials(ann.email, '')).toBeNull();
  });
});

describe('upsertGoogleUser', () => {
  it('creates a new Google user with the verification time it is given', async () => {
    const user = await upsertGoogleUser(annFromGoogle);

    const { emailVerifiedAt } = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(emailVerifiedAt).toEqual(annFromGoogle.emailVerifiedAt);
  });

  it('signs a returning Google user into their account', async () => {
    const created = await upsertGoogleUser(annFromGoogle);

    const user = await upsertGoogleUser({ ...annFromGoogle, name: 'Ann G.' });

    expect(user.id).toBe(created.id);
    expect(user.name).toBe('Ann');
    expect(await db.user.count()).toBe(1);
  });

  it('links to a verified password account, which keeps its password', async () => {
    const created = await createUser(ann);
    await db.user.update({ where: { id: created.id }, data: { emailVerifiedAt: new Date() } });

    const user = await upsertGoogleUser(annFromGoogle);

    expect(user.id).toBe(created.id);
    expect(await db.user.count()).toBe(1);
    expect(await findUserByCredentials(ann.email, ann.password)).toMatchObject({ id: created.id });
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

describe('isUnverifiedPasswordAccount', () => {
  it('is true for a password account whose email is not verified, so Google is refused', async () => {
    await createUser(ann);

    expect(await isUnverifiedPasswordAccount(ann.email)).toBe(true);
  });

  it('is false once the password account has verified its email, so Google may link', async () => {
    const { id } = await createUser(ann);
    await db.user.update({ where: { id }, data: { emailVerifiedAt: new Date() } });

    expect(await isUnverifiedPasswordAccount(ann.email)).toBe(false);
  });

  it('is false for a Google account and for an unknown email', async () => {
    await upsertGoogleUser(annFromGoogle);

    expect(await isUnverifiedPasswordAccount(ann.email)).toBe(false);
    expect(await isUnverifiedPasswordAccount('nobody@example.com')).toBe(false);
  });
});
