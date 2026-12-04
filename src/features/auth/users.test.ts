import { describe, expect, it } from 'vitest';
import { createUser, findUserByCredentials, upsertGoogleUser } from '@/features/auth/users';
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
  it('signs a Google user into the existing account with the same email', async () => {
    const created = await createUser(ann);

    const user = await upsertGoogleUser({ name: 'Ann G.', email: ann.email, image: null });

    expect(user.id).toBe(created.id);
    expect(user.name).toBe('Ann');
    expect(await db.user.count()).toBe(1);
  });
});
