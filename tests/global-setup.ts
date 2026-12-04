import { execFileSync } from 'node:child_process';
import type { TestProject } from 'vitest/node';

export default function applyMigrations(project: TestProject) {
  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
    stdio: 'inherit',
    env: {
      ...process.env,
      DATABASE_URL: project.config.env['DATABASE_URL'],
      PRISMA_HIDE_UPDATE_MESSAGE: '1',
    },
  });
}
