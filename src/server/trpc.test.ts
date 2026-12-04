import type { Session } from 'next-auth';
import { describe, expect, it, vi } from 'vitest';
import { createAction, protectedProcedure } from '@/server/trpc';

const { auth } = vi.hoisted(() => ({ auth: vi.fn<() => Promise<Session | null>>() }));
vi.mock('@/server/auth', () => ({ auth }));

const whoAmI = createAction(protectedProcedure.mutation(({ ctx }) => ctx.userId));

describe('protectedProcedure', () => {
  it('returns UNAUTHORIZED without a session', async () => {
    auth.mockResolvedValue(null);

    expect(await whoAmI()).toMatchObject({ error: { data: { code: 'UNAUTHORIZED' } } });
  });

  it('takes the user id from the session', async () => {
    auth.mockResolvedValue({ user: { id: 'user-a' }, expires: '2099-01-01T00:00:00.000Z' });

    expect(await whoAmI()).toEqual({ result: { data: 'user-a' } });
  });
});
