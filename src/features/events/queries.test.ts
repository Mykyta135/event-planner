import type { Session } from 'next-auth';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EVENTS_PER_PAGE, listEventsInRange, listEventsPage } from '@/features/events/queries';
import type { EventFilters } from '@/features/events/search-params';
import type { Importance } from '@/generated/prisma/enums';
import { db } from '@/server/db';
import { createTestUser, sessionFor } from '../../../tests/fixtures';

const { auth } = vi.hoisted(() => ({ auth: vi.fn<() => Promise<Session | null>>() }));
vi.mock('@/server/auth', () => ({ auth }));

const noFilters: EventFilters = { q: '', importance: [] };

let ann: string;
let bob: string;

beforeEach(async () => {
  ann = await createTestUser('Ann');
  bob = await createTestUser('Bob');
  auth.mockResolvedValue(sessionFor(ann));
});

function eventAt(userId: string, title: string, startsAt: string) {
  return { userId, title, startsAt: new Date(startsAt) };
}

function titlesOf(events: { title: string }[]) {
  return events.map((event) => event.title);
}

describe('listEventsPage', () => {
  it("lists the user's upcoming events soonest first and past events latest first", async () => {
    await db.event.createMany({
      data: [
        eventAt(ann, 'Last year', '2020-06-01T10:00:00Z'),
        eventAt(ann, 'Long ago', '2020-01-01T10:00:00Z'),
        eventAt(ann, 'Far ahead', '2099-06-01T10:00:00Z'),
        eventAt(ann, 'Next up', '2099-01-01T10:00:00Z'),
        eventAt(bob, "Bob's future", '2099-01-01T10:00:00Z'),
        eventAt(bob, "Bob's past", '2020-01-01T10:00:00Z'),
      ],
    });

    const upcoming = await listEventsPage({ ...noFilters, period: 'upcoming', page: 1 });
    const past = await listEventsPage({ ...noFilters, period: 'past', page: 1 });

    expect(titlesOf(upcoming.events)).toEqual(['Next up', 'Far ahead']);
    expect(titlesOf(past.events)).toEqual(['Last year', 'Long ago']);
  });

  it('matches the keyword in the title or description, ignoring case, among own events only', async () => {
    await db.event.createMany({
      data: [
        { ...eventAt(ann, 'Team STANDUP', '2099-01-01T09:00:00Z') },
        { ...eventAt(ann, 'Lunch', '2099-01-02T12:00:00Z'), description: 'Skip the standup notes' },
        eventAt(ann, 'Dentist', '2099-01-03T15:00:00Z'),
        eventAt(bob, 'Standup', '2099-01-01T09:00:00Z'),
      ],
    });

    const { events } = await listEventsPage({ ...noFilters, q: '  standup ', period: 'upcoming', page: 1 });

    expect(titlesOf(events)).toEqual(['Team STANDUP', 'Lunch']);
  });

  it('treats % and _ in the keyword as plain characters', async () => {
    await db.event.createMany({
      data: [
        eventAt(ann, 'Sale 50% off', '2099-01-01T09:00:00Z'),
        eventAt(ann, 'Sale 500', '2099-01-02T09:00:00Z'),
        eventAt(ann, 'file_name review', '2099-01-03T09:00:00Z'),
        eventAt(ann, 'filename review', '2099-01-04T09:00:00Z'),
      ],
    });

    const percent = await listEventsPage({ ...noFilters, q: '50%', period: 'upcoming', page: 1 });
    const underscore = await listEventsPage({ ...noFilters, q: 'file_', period: 'upcoming', page: 1 });

    expect(titlesOf(percent.events)).toEqual(['Sale 50% off']);
    expect(titlesOf(underscore.events)).toEqual(['file_name review']);
  });

  it('keeps only the selected importance levels', async () => {
    const levels: Importance[] = ['NORMAL', 'IMPORTANT', 'CRITICAL'];
    await db.event.createMany({
      data: levels.map((importance, index) => ({
        ...eventAt(ann, importance, `2099-01-0${index + 1}T09:00:00Z`),
        importance,
      })),
    });

    const { events } = await listEventsPage({
      q: '',
      importance: ['CRITICAL', 'NORMAL'],
      period: 'upcoming',
      page: 1,
    });

    expect(titlesOf(events)).toEqual(['NORMAL', 'CRITICAL']);
  });

  it('pages by a fixed size and serves the last page for a page past the end', async () => {
    await db.event.createMany({
      data: Array.from({ length: EVENTS_PER_PAGE + 3 }, (_, index) =>
        eventAt(ann, `Event ${index + 1}`, new Date(Date.UTC(2099, 0, index + 1)).toISOString()),
      ),
    });

    const first = await listEventsPage({ ...noFilters, period: 'upcoming', page: 1 });
    const beyond = await listEventsPage({ ...noFilters, period: 'upcoming', page: 99 });

    expect(first).toMatchObject({ page: 1, pageCount: 2 });
    expect(first.events).toHaveLength(EVENTS_PER_PAGE);
    expect(beyond).toMatchObject({ page: 2, pageCount: 2 });
    expect(titlesOf(beyond.events)).toEqual(['Event 21', 'Event 22', 'Event 23']);
  });

  it('keeps an event that has started but not ended among the upcoming ones', async () => {
    const hour = 60 * 60 * 1000;
    const now = Date.now();
    await db.event.createMany({
      data: [
        { ...eventAt(ann, 'In progress', new Date(now - hour).toISOString()), endsAt: new Date(now + hour) },
        { ...eventAt(ann, 'Finished', new Date(now - 2 * hour).toISOString()), endsAt: new Date(now - hour) },
        eventAt(ann, 'Started, no end', new Date(now - hour).toISOString()),
      ],
    });

    const upcoming = await listEventsPage({ ...noFilters, period: 'upcoming', page: 1 });
    const past = await listEventsPage({ ...noFilters, period: 'past', page: 1 });

    expect(titlesOf(upcoming.events)).toEqual(['In progress']);
    expect(titlesOf(past.events)).toEqual(['Started, no end', 'Finished']);
  });

  it('returns an empty first page when nothing matches', async () => {
    expect(await listEventsPage({ ...noFilters, period: 'upcoming', page: 3 })).toEqual({
      events: [],
      page: 1,
      pageCount: 0,
    });
  });

  it('sends a guest to the login page', async () => {
    auth.mockResolvedValue(null);

    await expect(listEventsPage({ ...noFilters, period: 'upcoming', page: 1 })).rejects.toThrow(
      'NEXT_REDIRECT',
    );
  });
});

describe('listEventsInRange', () => {
  it("returns only the user's events from the month and a week either side, oldest first", async () => {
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

    const events = await listEventsInRange('month', '2026-12-17', noFilters);

    expect(titlesOf(events)).toEqual([
      'Grid overflow',
      'First of the month',
      'Mid month',
      'Next month overflow',
    ]);
  });

  it('returns the Sunday-to-Saturday week around the date and a day either side', async () => {
    await db.event.createMany({
      data: [
        eventAt(ann, 'Too early', '2026-12-04T23:59:59Z'),
        eventAt(ann, 'Saturday before', '2026-12-05T00:00:00Z'),
        eventAt(ann, 'Wednesday', '2026-12-09T10:00:00Z'),
        eventAt(ann, 'Sunday after', '2026-12-13T23:59:59Z'),
        eventAt(ann, 'Too late', '2026-12-14T00:00:00Z'),
        eventAt(bob, "Bob's event", '2026-12-09T10:00:00Z'),
      ],
    });

    const events = await listEventsInRange('week', '2026-12-10', noFilters);

    expect(titlesOf(events)).toEqual(['Saturday before', 'Wednesday', 'Sunday after']);
  });

  it('returns the day and a day either side', async () => {
    await db.event.createMany({
      data: [
        eventAt(ann, 'Too early', '2026-12-08T23:59:59Z'),
        eventAt(ann, 'Day before', '2026-12-09T00:00:00Z'),
        eventAt(ann, 'On the day', '2026-12-10T10:00:00Z'),
        eventAt(ann, 'Day after', '2026-12-11T23:59:59Z'),
        eventAt(ann, 'Too late', '2026-12-12T00:00:00Z'),
        eventAt(bob, "Bob's event", '2026-12-10T10:00:00Z'),
      ],
    });

    const events = await listEventsInRange('day', '2026-12-10', noFilters);

    expect(titlesOf(events)).toEqual(['Day before', 'On the day', 'Day after']);
  });

  it('includes an event that started before the range and ends inside it', async () => {
    await db.event.createMany({
      data: [
        { ...eventAt(ann, 'Conference', '2026-12-01T09:00:00Z'), endsAt: new Date('2026-12-10T12:00:00Z') },
        { ...eventAt(ann, 'Over before', '2026-12-01T09:00:00Z'), endsAt: new Date('2026-12-08T23:00:00Z') },
      ],
    });

    const events = await listEventsInRange('day', '2026-12-10', noFilters);

    expect(titlesOf(events)).toEqual(['Conference']);
  });

  it('applies the keyword and importance filters', async () => {
    await db.event.createMany({
      data: [
        { ...eventAt(ann, 'Board review', '2026-12-10T09:00:00Z'), importance: 'CRITICAL' },
        { ...eventAt(ann, 'Code review', '2026-12-11T09:00:00Z'), importance: 'NORMAL' },
        { ...eventAt(ann, 'Board dinner', '2026-12-12T19:00:00Z'), importance: 'IMPORTANT' },
      ],
    });

    const events = await listEventsInRange('month', '2026-12-01', { q: 'review', importance: ['CRITICAL'] });

    expect(titlesOf(events)).toEqual(['Board review']);
  });

  it('sends a guest to the login page', async () => {
    auth.mockResolvedValue(null);

    await expect(listEventsInRange('month', '2026-12-01', noFilters)).rejects.toThrow('NEXT_REDIRECT');
  });
});
