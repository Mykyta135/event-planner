'use server';

import { TRPCError } from '@trpc/server';
import { headers } from 'next/headers';
import { CredentialsSignin } from 'next-auth';
import {
  findUnverifiedEmail,
  isVerificationResendAllowed,
  sendVerificationEmail,
} from '@/features/auth/email-verification';
import {
  deleteAccountSchema,
  googleLoginInputSchema,
  loginInputSchema,
  registerInputSchema,
} from '@/features/auth/schemas';
import {
  isRegistrationAllowed,
  tooManyAttemptsError,
  TooManyLoginAttempts,
} from '@/features/auth/sign-in-limits';
import { createUser, deleteUser } from '@/features/auth/users';
import { signIn, signOut } from '@/server/auth';
import { isEmailEnabled } from '@/server/email';
import { isUniqueViolation } from '@/server/prisma-errors';
import { clientIp } from '@/server/rate-limit';
import { createAction, protectedProcedure, publicProcedure } from '@/server/trpc';

const HOME_PATH = '/calendar';

// Each signIn sets the session cookie and redirects; the redirect is rethrown to Next.

export const register = createAction(
  publicProcedure.input(registerInputSchema).mutation(async ({ input }) => {
    if (!(await isRegistrationAllowed(clientIp(await headers())))) throw tooManyAttemptsError();
    const user = await createUser(input).catch((error: unknown) => {
      if (isUniqueViolation(error)) {
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'An account with this email already exists',
        });
      }
      throw error;
    });
    // Unverified users can use the app and the banner offers a new link, so a failed send must not
    // fail the registration. The error names only Resend's status, never the address.
    if (isEmailEnabled) {
      await sendVerificationEmail(user).catch((error: unknown) => {
        console.error('Verification email not sent', error);
      });
    }
    await signIn('credentials', {
      email: input.email,
      password: input.password,
      redirectTo: input.callbackPath ?? HOME_PATH,
    });
  }),
);

export const resendVerificationEmail = createAction(
  protectedProcedure.mutation(async ({ ctx }) => {
    const email = await findUnverifiedEmail(ctx.userId);
    // Already verified (the link was opened in another tab): there is nothing to resend.
    if (!email) return;
    if (!(await isVerificationResendAllowed(ctx.userId))) {
      throw new TRPCError({
        code: 'TOO_MANY_REQUESTS',
        message: 'You can ask for 3 links an hour. Check your inbox or try again later.',
      });
    }
    await sendVerificationEmail({ id: ctx.userId, email });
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
      if (error instanceof TooManyLoginAttempts) throw tooManyAttemptsError();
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

export const deleteAccount = createAction(
  protectedProcedure.input(deleteAccountSchema).mutation(async ({ ctx, input }) => {
    const isDeleted = await deleteUser({ id: ctx.userId, email: input.email });
    if (!isDeleted) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: "The email doesn't match your account" });
    }
    await signOut({ redirectTo: '/login' });
  }),
);
