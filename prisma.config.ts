import { loadEnvConfig } from '@next/env';
import { defineConfig } from 'prisma/config';

// The Prisma CLI doesn't read .env files; load them the way Next does, so both see the same values.
loadEnvConfig(process.cwd());

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env['DATABASE_URL'] },
});
