import 'server-only';
import { experimental_createServerActionHandler } from '@trpc/next/app-dir/server';
import { initTRPC, TRPCError } from '@trpc/server';
import { auth } from '@/server/auth';

async function createContext() {
  const session = await auth();
  return { userId: session?.user.id ?? null };
}

const t = initTRPC.context<typeof createContext>().create({
  // An unexpected error's message can hold SQL or library internals: it is logged, not returned.
  errorFormatter({ shape, error }) {
    if (error.code !== 'INTERNAL_SERVER_ERROR') return shape;
    return { ...shape, message: 'Something went wrong' };
  },
});

export const publicProcedure = t.procedure;

export const protectedProcedure = t.procedure.use(({ ctx, next }) => {
  if (!ctx.userId) throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Sign in to continue' });
  return next({ ctx: { userId: ctx.userId } });
});

/**
 * Wraps a procedure as a server action that returns `{ result } | { error }` instead of throwing,
 * so the error code and field errors reach the client even though Next masks thrown errors in
 * production. Next redirects are rethrown and still navigate.
 */
export const createAction = experimental_createServerActionHandler(t, {
  createContext,
  onError({ error }) {
    if (error.code === 'INTERNAL_SERVER_ERROR') console.error(error);
  },
});
