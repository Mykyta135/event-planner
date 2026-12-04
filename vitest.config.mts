import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: 'node',
    globalSetup: ['./tests/global-setup.ts'],
    setupFiles: ['./tests/setup.ts'],
    // Synthetic values only. Every run truncates this database: never point it at development data.
    env: {
      NODE_ENV: 'test',
      DATABASE_URL:
        process.env['TEST_DATABASE_URL'] ?? 'postgresql://planner:planner@localhost:5441/planner_test',
      AUTH_SECRET: 'vitest-only-secret-not-used-anywhere-else',
    },
    // The files share one database and truncate it before each test.
    fileParallelism: false,
    // They import `next/server` and `next/navigation` without an extension, which only a bundler
    // resolves.
    server: { deps: { inline: ['next-auth', '@trpc/next', '@trpc/server'] } },
  },
});
