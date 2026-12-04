import 'server-only';
import { z } from 'zod';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    DATABASE_URL: z.url(),
    // Signs and encrypts the session JWT; `openssl rand -base64 33` gives enough entropy.
    AUTH_SECRET: z.string().min(32),
    AUTH_GOOGLE_ID: z.string().min(1).optional(),
    AUTH_GOOGLE_SECRET: z.string().min(1).optional(),
  })
  .refine((values) => Boolean(values.AUTH_GOOGLE_ID) === Boolean(values.AUTH_GOOGLE_SECRET), {
    message: 'Set both AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET, or neither',
    path: ['AUTH_GOOGLE_ID'],
  });

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  // Fail at startup with every problem listed, not at the first request that needs the value.
  throw new Error(`Invalid environment variables:\n${z.prettifyError(parsed.error)}`);
}

export const env = parsed.data;
