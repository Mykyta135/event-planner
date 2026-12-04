import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReminderRun } from '@/features/events/reminder-emails';

const { sendDueReminders } = vi.hoisted(() => ({ sendDueReminders: vi.fn<() => Promise<ReminderRun>>() }));
vi.mock('@/features/events/reminder-emails', () => ({ sendDueReminders }));

const CRON_SECRET = 'vitest-only-cron-secret-0123456789abcdef';
const emailEnv = {
  RESEND_API_KEY: 're_vitest_only_key',
  EMAIL_FROM: 'Event Planner <planner@example.com>',
  APP_URL: 'https://planner.example.com',
};

// The env is parsed once at import, so each configuration needs a fresh copy of the modules.
async function loadRoute(values: Record<string, string | undefined>) {
  for (const [name, value] of Object.entries(values)) vi.stubEnv(name, value);
  vi.resetModules();
  return import('@/app/api/cron/reminders/route');
}

function cronRequest(authorization?: string): Request {
  return new Request('https://planner.example.com/api/cron/reminders', {
    headers: authorization === undefined ? {} : { authorization },
  });
}

beforeEach(() => {
  sendDueReminders.mockReset().mockResolvedValue({ sent: 2, failed: 1, deferred: 0 });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('GET /api/cron/reminders', () => {
  it('runs the reminders for the scheduler and returns the counts', async () => {
    const { GET } = await loadRoute({ ...emailEnv, CRON_SECRET });

    const response = await GET(cronRequest(`Bearer ${CRON_SECRET}`));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ sent: 2, failed: 1, deferred: 0 });
    expect(sendDueReminders).toHaveBeenCalledOnce();
  });

  it.each([
    ['no header', undefined],
    ['a wrong secret of the same length', `Bearer ${CRON_SECRET.replace(/.$/, 'X')}`],
    ['a shorter secret', `Bearer ${CRON_SECRET.slice(0, -1)}`],
    ['the secret without the Bearer scheme', CRON_SECRET],
  ])('answers 401 to %s and runs nothing', async (_, authorization) => {
    const { GET } = await loadRoute({ ...emailEnv, CRON_SECRET });

    expect((await GET(cronRequest(authorization))).status).toBe(401);
    expect(sendDueReminders).not.toHaveBeenCalled();
  });

  it.each([
    ['CRON_SECRET is not set', { ...emailEnv, CRON_SECRET: undefined }],
    [
      'email is not configured',
      { RESEND_API_KEY: undefined, EMAIL_FROM: undefined, APP_URL: undefined, CRON_SECRET },
    ],
  ])('answers 404 when %s', async (_, values) => {
    const { GET } = await loadRoute(values);

    expect((await GET(cronRequest(`Bearer ${CRON_SECRET}`))).status).toBe(404);
    expect(sendDueReminders).not.toHaveBeenCalled();
  });

  it('refuses to start with a short CRON_SECRET', async () => {
    await expect(loadRoute({ ...emailEnv, CRON_SECRET: 'too-short' })).rejects.toThrow('CRON_SECRET');
  });
});
