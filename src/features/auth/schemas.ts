import { z } from '@/lib/zod';

// Trimmed and lower-cased before the check, so "Ann@Mail.com " and "ann@mail.com" are one account.
const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Enter a valid email address').max(254, 'Email is too long'));

// The upper bound keeps argon2 from hashing megabytes sent by a client.
const password = z.string().max(128, 'Use at most 128 characters');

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
  password: password.min(8, 'Use at least 8 characters'),
});

export const registerInputSchema = registerSchema.extend({ callbackPath });

export const googleLoginInputSchema = z.object({ callbackPath });

// The typed email is the confirmation; the server checks it too, not only the dialog.
export const deleteAccountSchema = z.object({ email });

export type LoginValues = z.input<typeof loginSchema>;
export type RegisterValues = z.input<typeof registerSchema>;
export type DeleteAccountValues = z.input<typeof deleteAccountSchema>;
