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
    RESEND_API_KEY: z.string().min(1).optional(),
    // A bare address or `Name <address>`, on a domain verified in Resend.
    EMAIL_FROM: z.string().min(3).max(320).optional(),
    // Links in emails are built on this, never on the request's Host header, which a client can set.
    APP_URL: z.url({ protocol: /^https?$/ }).optional(),
    // The scheduler sends it as a Bearer token to the reminder run; without it the run is off.
    CRON_SECRET: z.string().min(32).optional(),
  })
  .refine((values) => Boolean(values.AUTH_GOOGLE_ID) === Boolean(values.AUTH_GOOGLE_SECRET), {
    message: 'Set both AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET, or neither',
    path: ['AUTH_GOOGLE_ID'],
  })
  .refine(
    (values) => new Set([values.RESEND_API_KEY, values.EMAIL_FROM, values.APP_URL].map(Boolean)).size === 1,
    {
      message: 'Set RESEND_API_KEY, EMAIL_FROM and APP_URL together, or none of them',
      path: ['RESEND_API_KEY'],
    },
  );

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  // Fail at startup with every problem listed, not at the first request that needs the value.
  throw new Error(`Invalid environment variables:\n${z.prettifyError(parsed.error)}`);
}

export const env = parsed.data;
