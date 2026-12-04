import type { Session } from 'next-auth';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { listEventsAroundMonth } from '@/features/events/queries';
import { db } from '@/server/db';
import { createTestUser, sessionFor } from '../../../tests/fixtures';

const { auth } = vi.hoisted(() => ({ auth: vi.fn<() => Promise<Session | null>>() }));
vi.mock('@/server/auth', () => ({ auth }));

let ann: string;

beforeEach(async () => {
  ann = await createTestUser('Ann');
  auth.mockResolvedValue(sessionFor(ann));
});

function eventAt(userId: string, title: string, startsAt: string) {
  return { userId, title, startsAt: new Date(startsAt) };
}

describe('listEventsAroundMonth', () => {
  it("returns only the user's events from the month and a week either side, oldest first", async () => {
    const bob = await createTestUser('Bob');
    await db.event.createMany({
      data: [
        eventAt(ann, 'Too early', '2026-11-23T23:59:59Z'),
        eventAt(ann, 'Grid overflow', '2026-11-24T00:00:00Z'),
        eventAt(ann, 'Mid month', '2026-12-15T12:00:00Z'),
        eventAt(ann, 'First of the month', '2026-12-01T08:00:00Z'),
        eventAt(ann, 'Next month overflow', '2027-01-07T23:00:00Z'),
        eventAt(ann, 'Too late', '2027-01-08T00:00:00Z'),
        eventAt(bob, "Bob's event", '2026-12-15T12:00:00Z'),
      ],
    });

    const events = await listEventsAroundMonth('2026-12');

    expect(events.map((event) => event.title)).toEqual([
      'Grid overflow',
      'First of the month',
      'Mid month',
      'Next month overflow',
    ]);
  });

  it('sends a guest to the login page', async () => {
    auth.mockResolvedValue(null);

    await expect(listEventsAroundMonth('2026-12')).rejects.toThrow('NEXT_REDIRECT');
  });
});
