import type { Session } from 'next-auth';
import { db } from '@/server/db';

export async function createTestUser(name: string): Promise<string> {
  const user = await db.user.create({
    data: { name, email: `${name.toLowerCase()}@example.com` },
    select: { id: true },
  });
  return user.id;
}

export function sessionFor(userId: string): Session {
  return { user: { id: userId }, expires: '2099-01-01T00:00:00.000Z' };
}
