import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server';
import { describe, expect, it } from 'vitest';
import { config } from '@/proxy';

describe('proxy matcher', () => {
  it('runs on pages', () => {
    expect(unstable_doesMiddlewareMatch({ config, url: '/calendar' })).toBe(true);
  });

  // The scheduler has no session: a guest redirect would turn the reminder run into a login page.
  it('skips API routes, the reminder run included', () => {
    expect(unstable_doesMiddlewareMatch({ config, url: '/api/cron/reminders' })).toBe(false);
  });
});
