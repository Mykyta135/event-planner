import { loadEnvConfig } from '@next/env';
import { defineConfig } from 'prisma/config';

// The Prisma CLI doesn't read .env files; load them the way Next does, so both see the same values.
loadEnvConfig(process.cwd());

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'tsx prisma/seed.ts' },
  // Migrations take a session-level lock, which a connection pooler can't hold. Neon provides the direct
  // URL separately; locally there is no pooler, so DATABASE_URL is already direct.
  datasource: { url: process.env['DATABASE_URL_UNPOOLED'] ?? process.env['DATABASE_URL'] },
});
