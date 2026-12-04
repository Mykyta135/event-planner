import { z } from '@/lib/zod';

// Trimmed and lower-cased before the check, so "Ann@Mail.com " and "ann@mail.com" are one account.
// Sharing uses it too: a shared address must compare equal to the stored account email.
export const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Enter a valid email address').max(254, 'Email is too long'));

// The upper bound keeps argon2 from hashing megabytes sent by a client.
const password = z.string().max(128, 'Use at most 128 characters');

// The rule for every password a user chooses: at registration and at a reset.
const newPassword = password.min(8, 'Use at least 8 characters');

// Only same-site paths: an absolute or protocol-relative URL here would be an open redirect.
const callbackPath = z
  .string()
  .max(512)
  .regex(/^\/(?![/\\])/)
  .optional()
  .catch(undefined);

export const loginSchema = z.object({
  email,
  password: password.min(1, 'Enter your password'),
});

export const loginInputSchema = loginSchema.extend({ callbackPath });

export const registerSchema = z.object({
  name: z.string().trim().min(1, 'Enter your name').max(100, 'Use at most 100 characters'),
  email,
  password: newPassword,
});

export const registerInputSchema = registerSchema.extend({ callbackPath });

export const googleLoginInputSchema = z.object({ callbackPath });

// The typed email is the confirmation; the server checks it too, not only the dialog.
export const deleteAccountSchema = z.object({ email });

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z.object({ password: newPassword });

// The token's exact shape is checked where it is consumed; the bound only keeps the input small.
export const resetPasswordInputSchema = resetPasswordSchema.extend({ token: z.string().max(64) });

export type LoginValues = z.input<typeof loginSchema>;
export type RegisterValues = z.input<typeof registerSchema>;
export type DeleteAccountValues = z.input<typeof deleteAccountSchema>;
