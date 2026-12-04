import 'server-only';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.url(),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  // Fail at startup with every problem listed, not at the first request that needs the value.
  throw new Error(`Invalid environment variables:\n${z.prettifyError(parsed.error)}`);
}

export const env = parsed.data;
