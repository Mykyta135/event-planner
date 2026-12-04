import { beforeEach, describe, expect, it } from 'vitest';
import {
  isRegistrationAllowed,
  TooManyLoginAttempts,
  verifyCredentialsWithLimit,
} from '@/features/auth/sign-in-limits';
import { createUser } from '@/features/auth/users';

const ann = { name: 'Ann', email: 'ann@example.com', password: 'correct horse' };
const ip = '203.0.113.7';

async function failLogins(times: number, from = ip) {
  for (let index = 0; index < times; index += 1) {
    await verifyCredentialsWithLimit({ email: ann.email, password: 'wrong password', ip: from });
  }
}

describe('verifyCredentialsWithLimit', () => {
  beforeEach(async () => {
    await createUser(ann);
  });

  it('refuses the 6th attempt after 5 failures from the same email and IP, even with the right password', async () => {
    await failLogins(5);

    await expect(verifyCredentialsWithLimit({ ...ann, ip })).rejects.toBeInstanceOf(TooManyLoginAttempts);
  });

  it('still lets the owner in from another IP', async () => {
    await failLogins(5);

    expect(await verifyCredentialsWithLimit({ ...ann, ip: '198.51.100.2' })).toMatchObject({
      email: ann.email,
    });
  });

  it('does not count successful sign-ins', async () => {
    for (let index = 0; index < 6; index += 1) await verifyCredentialsWithLimit({ ...ann, ip });

    expect(await verifyCredentialsWithLimit({ ...ann, ip })).toMatchObject({ email: ann.email });
  });

  it('refuses an IP after 30 failures across different accounts', async () => {
    for (let index = 0; index < 30; index += 1) {
      await verifyCredentialsWithLimit({ email: `user${index}@example.com`, password: 'guess', ip });
    }

    await expect(verifyCredentialsWithLimit({ ...ann, ip })).rejects.toBeInstanceOf(TooManyLoginAttempts);
  });
});

describe('isRegistrationAllowed', () => {
  it('allows 5 registrations an hour from one IP', async () => {
    const allowed = [];
    for (let index = 0; index < 6; index += 1) allowed.push(await isRegistrationAllowed(ip));

    expect(allowed).toEqual([true, true, true, true, true, false]);
    expect(await isRegistrationAllowed('198.51.100.2')).toBe(true);
  });
});
