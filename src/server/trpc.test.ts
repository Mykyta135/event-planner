import { TRPCError } from '@trpc/server';
import { redirect } from 'next/navigation';
import type { Session } from 'next-auth';
import { describe, expect, it, vi } from 'vitest';
import { createAction, protectedProcedure, publicProcedure } from '@/server/trpc';
import { sessionFor } from '../../tests/fixtures';

const { auth } = vi.hoisted(() => ({ auth: vi.fn<() => Promise<Session | null>>() }));
vi.mock('@/server/auth', () => ({ auth }));

describe('protectedProcedure', () => {
  const whoAmI = createAction(protectedProcedure.mutation(({ ctx }) => ctx.userId));

  it('returns UNAUTHORIZED without a session', async () => {
    auth.mockResolvedValue(null);

    expect(await whoAmI()).toMatchObject({ error: { data: { code: 'UNAUTHORIZED' } } });
  });

  it('takes the user id from the session', async () => {
    auth.mockResolvedValue(sessionFor('user-a'));

    expect(await whoAmI()).toEqual({ result: { data: 'user-a' } });
  });
});

describe('createAction', () => {
  it('lets a Next redirect through without logging it as an error', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const goHome = createAction(publicProcedure.mutation(() => redirect('/calendar')));

    await expect(goHome()).rejects.toThrow('NEXT_REDIRECT');
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('returns NOT_FOUND as an error instead of rendering the 404 page', async () => {
    const findNothing = createAction(
      publicProcedure.mutation(() => {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Event not found' });
      }),
    );

    expect(await findNothing()).toMatchObject({
      error: { message: 'Event not found', data: { code: 'NOT_FOUND' } },
    });
  });

  it('hides the message of an unexpected error', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const crash = createAction(
      publicProcedure.mutation(() => {
        throw new Error('relation "events" does not exist');
      }),
    );

    expect(await crash()).toMatchObject({
      error: { message: 'Something went wrong', data: { code: 'INTERNAL_SERVER_ERROR' } },
    });
  });
});
