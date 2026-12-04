import 'server-only';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@/generated/prisma/client';
import { env } from '@/server/env';

declare global {
  // Next dev re-evaluates modules on every edit; one client per process keeps connections from piling up.
  var prismaClient: PrismaClient | undefined;
}

export const db =
  globalThis.prismaClient ??
  new PrismaClient({ adapter: new PrismaPg({ connectionString: env.DATABASE_URL }) });

if (env.NODE_ENV !== 'production') {
  globalThis.prismaClient = db;
}
