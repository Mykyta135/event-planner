import { afterAll, beforeEach, vi } from 'vitest';
import { db } from '@/server/db';

// The marker package throws outside React Server Components; tests call server modules directly.
vi.mock('server-only', () => ({}));

beforeEach(async () => {
  await db.$executeRaw`TRUNCATE TABLE users, rate_limit_hits CASCADE`;
});

afterAll(async () => {
  await db.$disconnect();
});
