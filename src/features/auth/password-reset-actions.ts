'use server';

import { TRPCError } from '@trpc/server';
import { headers } from 'next/headers';
import { after } from 'next/server';
import { resetPasswordWithToken, sendPasswordResetLink } from '@/features/auth/password-reset';
import { forgotPasswordSchema, resetPasswordInputSchema } from '@/features/auth/schemas';
import { isPasswordResetAllowed, tooManyAttemptsError } from '@/features/auth/sign-in-limits';
import { isEmailEnabled } from '@/server/email';
import { clientIp } from '@/server/rate-limit';
import { createAction, publicProcedure } from '@/server/trpc';

// Without email settings the pages are 404s; the actions refuse the same way.
const emailOnlyProcedure = publicProcedure.use(({ next }) => {
  if (!isEmailEnabled) throw new TRPCError({ code: 'NOT_FOUND', message: 'Password reset is not available' });
  return next();
});

export const requestPasswordReset = createAction(
  emailOnlyProcedure.input(forgotPasswordSchema).mutation(async ({ input }) => {
    if (!(await isPasswordResetAllowed(input.email, clientIp(await headers())))) {
      throw tooManyAttemptsError();
    }
    // The lookup and the email run after the response is sent, so its timing can't tell
    // whether the account exists.
    after(() => sendPasswordResetLink(input.email));
  }),
);

export const resetPassword = createAction(
  emailOnlyProcedure.input(resetPasswordInputSchema).mutation(async ({ input }) => {
    if (!(await resetPasswordWithToken(input))) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'This link is invalid or has expired' });
    }
  }),
);
