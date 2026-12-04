import type { Session } from 'next-auth';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createEvent,
  deleteEvent,
  deleteEventSeries,
  rescheduleEvent,
  updateEvent,
  updateEventSeries,
} from '@/features/events/actions';
import { createEventInputSchema, MAX_EVENTS_PER_USER } from '@/features/events/schemas';
import { db } from '@/server/db';
import { createTestUser, sessionFor } from '../../../tests/fixtures';

const { auth } = vi.hoisted(() => ({ auth: vi.fn<() => Promise<Session | null>>() }));
vi.mock('@/server/auth', () => ({ auth }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

const fields = {
  title: 'Dentist',
  description: '',
  startsAt: new Date('2026-12-10T09:30:00Z'),
  endsAt: null,
  isAllDay: false,
  importance: 'IMPORTANT' as const,
  remindBefore: null,
};

const input = { ...fields, recurrence: null };

// 10:30 in Kyiv on Thursday 10 December, every week to the end of the year: four events.
const weekly = {
  frequency: 'WEEKLY' as const,
  interval: 1,
  until: '2026-12-31',
  timeZone: 'Europe/Kyiv',
};

async function createWeeklySeries(userId: string) {
  auth.mockResolvedValue(sessionFor(userId));
  await createEvent({ ...input, endsAt: new Date('2026-12-10T10:30:00Z'), recurrence: weekly });
  auth.mockResolvedValue(sessionFor(ann));
  return db.event.findMany({ where: { userId }, orderBy: { startsAt: 'asc' } });
}

let ann: string;
let bob: string;

beforeEach(async () => {
  ann = await createTestUser('Ann');
  bob = await createTestUser('Bob');
  auth.mockResolvedValue(sessionFor(ann));
});

describe('createEvent', () => {
  it('creates an event owned by the signed-in user', async () => {
    const response = await createEvent({ ...input, title: '  Dentist  ' });

    expect(response).toMatchObject({
      result: { data: { title: 'Dentist', description: null, importance: 'IMPORTANT' } },
    });
    expect(await db.event.findFirstOrThrow()).toMatchObject({ userId: ann, startsAt: input.startsAt });
  });

  it('returns BAD_REQUEST for an empty title and creates nothing', async () => {
    const response = await createEvent({ ...input, title: '   ' });

    expect(response).toMatchObject({ error: { data: { code: 'BAD_REQUEST' } } });
    expect(await db.event.count()).toBe(0);
  });

  it('returns UNAUTHORIZED without a session', async () => {
    auth.mockResolvedValue(null);

    expect(await createEvent(input)).toMatchObject({ error: { data: { code: 'UNAUTHORIZED' } } });
    expect(await db.event.count()).toBe(0);
  });

  it('returns FORBIDDEN once the user has the maximum number of events', async () => {
    const events = Array.from({ length: MAX_EVENTS_PER_USER }, () => ({ ...fields, userId: ann }));
    await db.event.createMany({ data: events });

    expect(await createEvent(input)).toMatchObject({ error: { data: { code: 'FORBIDDEN' } } });
    expect(await db.event.count()).toBe(MAX_EVENTS_PER_USER);

    auth.mockResolvedValue(sessionFor(bob));
    expect(await createEvent(input)).toHaveProperty('result');
  });

  it('stores an end time and an all-day event', async () => {
    const endsAt = new Date('2026-12-10T11:00:00Z');
    const allDay = { startsAt: new Date('2026-12-11T00:00:00Z'), endsAt: new Date('2026-12-12T00:00:00Z') };

    await createEvent({ ...input, endsAt });
    await createEvent({ ...input, title: 'Holiday', ...allDay, isAllDay: true });

    expect(await db.event.findMany({ orderBy: { startsAt: 'asc' } })).toMatchObject([
      { endsAt, isAllDay: false },
      { title: 'Holiday', ...allDay, isAllDay: true },
    ]);
  });

  it.each([
    ['an end before the start', { endsAt: new Date('2026-12-10T09:00:00Z') }],
    ['an end equal to the start', { endsAt: input.startsAt }],
    ['an all-day event without an end', { isAllDay: true }],
  ])('returns BAD_REQUEST for %s and creates nothing', async (_, fields) => {
    const response = await createEvent({ ...input, ...fields });

    expect(response).toMatchObject({ error: { data: { code: 'BAD_REQUEST' } } });
    expect(await db.event.count()).toBe(0);
  });
});

describe('createEvent with a repeat rule', () => {
  it('creates one event per occurrence, all in one series of the user', async () => {
    const events = await createWeeklySeries(ann);

    expect(events.map((event) => event.startsAt.toISOString())).toEqual([
      '2026-12-10T09:30:00.000Z',
      '2026-12-17T09:30:00.000Z',
      '2026-12-24T09:30:00.000Z',
      '2026-12-31T09:30:00.000Z',
    ]);
    expect(events[3]).toMatchObject({ title: 'Dentist', endsAt: new Date('2026-12-31T10:30:00Z') });
    const series = await db.eventSeries.findFirstOrThrow();
    expect(series).toMatchObject({ userId: ann, frequency: 'WEEKLY', timeZone: 'Europe/Kyiv' });
    expect(events.every((event) => event.seriesId === series.id)).toBe(true);
  });

  it.each([
    ['more than the maximum number of events', { frequency: 'DAILY' as const, until: '2028-01-01' }],
    ['a last day before the start', { until: '2026-12-09' }],
    ['an unknown time zone', { timeZone: 'Mars/Olympus' }],
    ['an interval over 30', { interval: 31 }],
  ])('returns BAD_REQUEST for %s and creates nothing', async (_, rule) => {
    const response = await createEvent({ ...input, recurrence: { ...weekly, ...rule } });

    expect(response).toMatchObject({ error: { data: { code: 'BAD_REQUEST' } } });
    expect(await db.event.count()).toBe(0);
    expect(await db.eventSeries.count()).toBe(0);
  });

  it('returns FORBIDDEN when the series would go over the per-user cap', async () => {
    const events = Array.from({ length: MAX_EVENTS_PER_USER - 3 }, () => ({ ...fields, userId: ann }));
    await db.event.createMany({ data: events });

    expect(await createEvent({ ...input, recurrence: weekly })).toMatchObject({
      error: { data: { code: 'FORBIDDEN' } },
    });
    expect(await db.eventSeries.count()).toBe(0);
  });
});

describe('updateEvent', () => {
  it("updates the user's own event", async () => {
    const { id } = await db.event.create({ data: { ...fields, userId: ann } });

    const response = await updateEvent({ ...input, id, title: 'Dentist, moved', importance: 'CRITICAL' });

    expect(response).toMatchObject({ result: { data: { title: 'Dentist, moved', importance: 'CRITICAL' } } });
  });

  it("returns NOT_FOUND for another user's event and leaves it unchanged", async () => {
    const { id } = await db.event.create({ data: { ...fields, userId: bob } });

    const response = await updateEvent({ ...input, id, title: 'Hijacked' });

    expect(response).toMatchObject({ error: { data: { code: 'NOT_FOUND' } } });
    expect(await db.event.findUniqueOrThrow({ where: { id } })).toMatchObject({ title: 'Dentist' });
  });
});

describe('rescheduleEvent', () => {
  const moved = {
    startsAt: new Date('2026-12-11T14:00:00Z'),
    endsAt: new Date('2026-12-11T15:30:00Z'),
    isAllDay: false,
  };

  it("moves the user's own event and keeps its other fields", async () => {
    const { id } = await db.event.create({ data: { ...fields, userId: ann } });

    const response = await rescheduleEvent({ id, ...moved });

    expect(response).toMatchObject({ result: { data: { title: 'Dentist', ...moved } } });
  });

  it("returns NOT_FOUND for another user's event and leaves it in place", async () => {
    const { id } = await db.event.create({ data: { ...fields, userId: bob } });

    expect(await rescheduleEvent({ id, ...moved })).toMatchObject({ error: { data: { code: 'NOT_FOUND' } } });
    expect(await db.event.findUniqueOrThrow({ where: { id } })).toMatchObject({ startsAt: input.startsAt });
  });

  it('returns BAD_REQUEST for an end before the start', async () => {
    const { id } = await db.event.create({ data: { ...fields, userId: ann } });

    const response = await rescheduleEvent({ id, ...moved, endsAt: new Date('2026-12-11T13:00:00Z') });

    expect(response).toMatchObject({ error: { data: { code: 'BAD_REQUEST' } } });
  });
});

describe('deleteEvent', () => {
  it("deletes the user's own event", async () => {
    const { id } = await db.event.create({ data: { ...fields, userId: ann } });

    expect(await deleteEvent({ id })).toEqual({ result: { data: undefined } });
    expect(await db.event.count()).toBe(0);
  });

  it("returns NOT_FOUND for another user's event and keeps it", async () => {
    const { id } = await db.event.create({ data: { ...fields, userId: bob } });

    expect(await deleteEvent({ id })).toMatchObject({ error: { data: { code: 'NOT_FOUND' } } });
    expect(await db.event.count()).toBe(1);
  });

  it('deletes one event of a series, and the series with its last event', async () => {
    const [first, ...rest] = await createWeeklySeries(ann);

    await deleteEvent({ id: first?.id ?? '' });

    expect(await db.event.count()).toBe(3);
    expect(await db.eventSeries.count()).toBe(1);

    for (const { id } of rest) await deleteEvent({ id });
    expect(await db.eventSeries.count()).toBe(0);
  });
});

describe('editing a series', () => {
  it('changes only the event itself through updateEvent', async () => {
    const [first, second] = await createWeeklySeries(ann);

    await updateEvent({ ...fields, id: second?.id ?? '', title: 'Dentist, moved' });

    expect(await db.event.findMany({ where: { title: 'Dentist' } })).toHaveLength(3);
    expect(await db.event.findUniqueOrThrow({ where: { id: first?.id ?? '' } })).toMatchObject({
      title: 'Dentist',
    });
  });

  it('applies new fields and time of day to every event through updateEventSeries', async () => {
    const [, second] = await createWeeklySeries(ann);

    // The second event moved to 14:00 Kyiv for an hour, and the title changed.
    const response = await updateEventSeries({
      ...input,
      id: second?.id ?? '',
      title: 'Physio',
      startsAt: new Date('2026-12-17T12:00:00Z'),
      endsAt: new Date('2026-12-17T13:00:00Z'),
      recurrence: weekly,
    });

    expect(response).toHaveProperty('result');
    const events = await db.event.findMany({ orderBy: { startsAt: 'asc' } });
    expect(events.map(({ title, startsAt }) => [title, startsAt.toISOString()])).toEqual([
      ['Physio', '2026-12-10T12:00:00.000Z'],
      ['Physio', '2026-12-17T12:00:00.000Z'],
      ['Physio', '2026-12-24T12:00:00.000Z'],
      ['Physio', '2026-12-31T12:00:00.000Z'],
    ]);
    expect(events[0]?.endsAt).toEqual(new Date('2026-12-10T13:00:00Z'));
    expect(await db.eventSeries.count()).toBe(1);
  });

  it('regenerates the events when the rule changes', async () => {
    const [first] = await createWeeklySeries(ann);

    await updateEventSeries({
      ...input,
      id: first?.id ?? '',
      recurrence: { ...weekly, frequency: 'DAILY', until: '2026-12-12' },
    });

    expect(await db.event.count()).toBe(3);
  });

  it('turns a single event into a series, and a series back into the edited event', async () => {
    const { id } = await db.event.create({ data: { ...fields, userId: ann } });

    await updateEventSeries({ ...input, id, recurrence: weekly });
    expect(await db.event.count({ where: { seriesId: { not: null } } })).toBe(4);

    const [, second] = await db.event.findMany({ orderBy: { startsAt: 'asc' } });
    await updateEventSeries({ ...input, id: second?.id ?? '', startsAt: new Date('2026-12-17T09:30:00Z') });

    expect(await db.event.findMany()).toMatchObject([
      { seriesId: null, startsAt: new Date('2026-12-17T09:30:00Z') },
    ]);
    expect(await db.eventSeries.count()).toBe(0);
  });

  it("returns NOT_FOUND for another user's series and leaves it unchanged", async () => {
    const [first] = await createWeeklySeries(bob);

    const response = await updateEventSeries({
      ...input,
      id: first?.id ?? '',
      title: 'Hijacked',
      recurrence: weekly,
    });

    expect(response).toMatchObject({ error: { data: { code: 'NOT_FOUND' } } });
    expect(await db.event.findMany({ where: { title: 'Dentist' } })).toHaveLength(4);
  });
});

describe('reminders', () => {
  const sent = { reminderSentAt: new Date('2026-12-10T09:20:00Z'), reminderAttempts: 1 };

  /** An event reminded an hour before, whose reminder has already gone out. */
  async function createRemindedEvent() {
    return db.event.create({
      data: { ...fields, userId: ann, remindBefore: 60, remindAt: new Date('2026-12-10T08:30:00Z'), ...sent },
    });
  }

  it('sets the reminder time from the start on create', async () => {
    await createEvent({ ...input, remindBefore: 10 });
    await createEvent({ ...input, title: 'No reminder' });

    expect(await db.event.findMany({ orderBy: { title: 'asc' } })).toMatchObject([
      {
        title: 'Dentist',
        remindBefore: 10,
        remindAt: new Date('2026-12-10T09:20:00Z'),
        reminderSentAt: null,
      },
      { title: 'No reminder', remindBefore: null, remindAt: null },
    ]);
  });

  it('accepts only the reminder options, in the input and in the database', async () => {
    expect(createEventInputSchema.safeParse({ ...input, remindBefore: 30 }).success).toBe(false);

    await expect(
      db.event.create({ data: { ...fields, userId: ann, remindBefore: 30, remindAt: new Date() } }),
    ).rejects.toThrow();
  });

  it('copies the reminder to every event of a series, each from its own start', async () => {
    await createEvent({ ...input, remindBefore: 1440, recurrence: weekly });

    const events = await db.event.findMany({ orderBy: { startsAt: 'asc' } });
    expect(events.map(({ remindBefore, remindAt }) => [remindBefore, remindAt?.toISOString()])).toEqual([
      [1440, '2026-12-09T09:30:00.000Z'],
      [1440, '2026-12-16T09:30:00.000Z'],
      [1440, '2026-12-23T09:30:00.000Z'],
      [1440, '2026-12-30T09:30:00.000Z'],
    ]);
  });

  it('keeps a sent reminder when an edit changes neither the start nor the reminder', async () => {
    const { id } = await createRemindedEvent();

    await updateEvent({ ...fields, id, remindBefore: 60, title: 'Dentist, room 4' });

    expect(await db.event.findUniqueOrThrow({ where: { id } })).toMatchObject(sent);
  });

  it('reminds again after an edit moves the event or changes its reminder', async () => {
    const { id } = await createRemindedEvent();
    const later = new Date('2026-12-10T12:00:00Z');

    await updateEvent({ ...fields, id, startsAt: later, remindBefore: 60 });
    expect(await db.event.findUniqueOrThrow({ where: { id } })).toMatchObject({
      remindAt: new Date('2026-12-10T11:00:00Z'),
      reminderSentAt: null,
      reminderAttempts: 0,
    });

    await db.event.update({ where: { id }, data: sent });
    await updateEvent({ ...fields, id, startsAt: later, remindBefore: 10 });
    expect(await db.event.findUniqueOrThrow({ where: { id } })).toMatchObject({
      remindAt: new Date('2026-12-10T11:50:00Z'),
      reminderSentAt: null,
    });

    await updateEvent({ ...fields, id, startsAt: later, remindBefore: null });
    expect(await db.event.findUniqueOrThrow({ where: { id } })).toMatchObject({ remindAt: null });
  });

  it('moves the reminder with a dragged event and reminds again', async () => {
    const { id } = await createRemindedEvent();

    await rescheduleEvent({ id, startsAt: new Date('2026-12-11T14:00:00Z'), endsAt: null, isAllDay: false });

    expect(await db.event.findUniqueOrThrow({ where: { id } })).toMatchObject({
      remindBefore: 60,
      remindAt: new Date('2026-12-11T13:00:00Z'),
      reminderSentAt: null,
      reminderAttempts: 0,
    });
  });

  it('recomputes the reminders of a series edit and keeps those of events that stay put', async () => {
    const [first, second] = await createWeeklySeries(ann);
    await db.event.updateMany({ data: { remindBefore: 60, remindAt: new Date(0) } });
    await db.event.update({ where: { id: first?.id ?? '' }, data: sent });

    await updateEventSeries({
      ...input,
      id: second?.id ?? '',
      title: 'Physio',
      startsAt: new Date('2026-12-17T09:30:00Z'),
      remindBefore: 60,
      recurrence: weekly,
    });

    const events = await db.event.findMany({ orderBy: { startsAt: 'asc' } });
    expect(events.map(({ remindAt }) => remindAt?.toISOString())).toEqual([
      '2026-12-10T08:30:00.000Z',
      '2026-12-17T08:30:00.000Z',
      '2026-12-24T08:30:00.000Z',
      '2026-12-31T08:30:00.000Z',
    ]);
    expect(events[0]).toMatchObject(sent);
    expect(events[1]).toMatchObject({ reminderSentAt: null, reminderAttempts: 0 });

    // An hour later moves every event, so none keeps its sent mark.
    await updateEventSeries({
      ...input,
      id: events[1]?.id ?? '',
      startsAt: new Date('2026-12-17T10:30:00Z'),
      remindBefore: 60,
      recurrence: weekly,
    });
    expect(await db.event.count({ where: { reminderSentAt: { not: null } } })).toBe(0);
  });
});

describe('deleteEventSeries', () => {
  it('deletes every event of the series', async () => {
    const [, second] = await createWeeklySeries(ann);
    await db.event.create({ data: { ...fields, userId: ann, title: 'Not in the series' } });

    expect(await deleteEventSeries({ id: second?.id ?? '' })).toEqual({ result: { data: undefined } });
    expect(await db.event.findMany()).toMatchObject([{ title: 'Not in the series' }]);
    expect(await db.eventSeries.count()).toBe(0);
  });

  it("returns NOT_FOUND for another user's series and keeps it", async () => {
    const [first] = await createWeeklySeries(bob);

    expect(await deleteEventSeries({ id: first?.id ?? '' })).toMatchObject({
      error: { data: { code: 'NOT_FOUND' } },
    });
    expect(await db.event.count()).toBe(4);
  });
});
