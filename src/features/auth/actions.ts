'use server';

import { TRPCError } from '@trpc/server';
import { CredentialsSignin } from 'next-auth';
import { googleLoginInputSchema, loginInputSchema, registerInputSchema } from '@/features/auth/schemas';
import { createUser } from '@/features/auth/users';
import { Prisma } from '@/generated/prisma/client';
import { signIn, signOut } from '@/server/auth';
import { createAction, publicProcedure } from '@/server/trpc';

const HOME_PATH = '/calendar';

// Each signIn sets the session cookie and redirects; the redirect is rethrown to Next.

export const register = createAction(
  publicProcedure.input(registerInputSchema).mutation(async ({ input }) => {
    try {
      await createUser(input);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'An account with this email already exists',
        });
      }
      throw error;
    }
    await signIn('credentials', {
      email: input.email,
      password: input.password,
      redirectTo: input.callbackPath ?? HOME_PATH,
    });
  }),
);

export const login = createAction(
  publicProcedure.input(loginInputSchema).mutation(async ({ input }) => {
    try {
      await signIn('credentials', {
        email: input.email,
        password: input.password,
        redirectTo: input.callbackPath ?? HOME_PATH,
      });
    } catch (error) {
      // One message for an unknown email, a wrong password and a Google-only account.
      if (error instanceof CredentialsSignin) {
        throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Wrong email or password' });
      }
      throw error;
    }
  }),
);

export const loginWithGoogle = createAction(
  publicProcedure.input(googleLoginInputSchema).mutation(async ({ input }) => {
    await signIn('google', { redirectTo: input.callbackPath ?? HOME_PATH });
  }),
);

// Public on purpose: signing out with an expired session should still land on /login.
export const logout = createAction(
  publicProcedure.mutation(async () => {
    await signOut({ redirectTo: '/login' });
  }),
);
