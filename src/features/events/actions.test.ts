import type { Session } from 'next-auth';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createEvent, deleteEvent, rescheduleEvent, updateEvent } from '@/features/events/actions';
import { MAX_EVENTS_PER_USER } from '@/features/events/schemas';
import { db } from '@/server/db';
import { createTestUser, sessionFor } from '../../../tests/fixtures';

const { auth } = vi.hoisted(() => ({ auth: vi.fn<() => Promise<Session | null>>() }));
vi.mock('@/server/auth', () => ({ auth }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

const input = {
  title: 'Dentist',
  description: '',
  startsAt: new Date('2026-12-10T09:30:00Z'),
  endsAt: null,
  isAllDay: false,
  importance: 'IMPORTANT' as const,
};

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
    const events = Array.from({ length: MAX_EVENTS_PER_USER }, () => ({ ...input, userId: ann }));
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

describe('updateEvent', () => {
  it("updates the user's own event", async () => {
    const { id } = await db.event.create({ data: { ...input, userId: ann } });

    const response = await updateEvent({ ...input, id, title: 'Dentist, moved', importance: 'CRITICAL' });

    expect(response).toMatchObject({ result: { data: { title: 'Dentist, moved', importance: 'CRITICAL' } } });
  });

  it("returns NOT_FOUND for another user's event and leaves it unchanged", async () => {
    const { id } = await db.event.create({ data: { ...input, userId: bob } });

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
    const { id } = await db.event.create({ data: { ...input, userId: ann } });

    const response = await rescheduleEvent({ id, ...moved });

    expect(response).toMatchObject({ result: { data: { title: 'Dentist', ...moved } } });
  });

  it("returns NOT_FOUND for another user's event and leaves it in place", async () => {
    const { id } = await db.event.create({ data: { ...input, userId: bob } });

    expect(await rescheduleEvent({ id, ...moved })).toMatchObject({ error: { data: { code: 'NOT_FOUND' } } });
    expect(await db.event.findUniqueOrThrow({ where: { id } })).toMatchObject({ startsAt: input.startsAt });
  });

  it('returns BAD_REQUEST for an end before the start', async () => {
    const { id } = await db.event.create({ data: { ...input, userId: ann } });

    const response = await rescheduleEvent({ id, ...moved, endsAt: new Date('2026-12-11T13:00:00Z') });

    expect(response).toMatchObject({ error: { data: { code: 'BAD_REQUEST' } } });
  });
});

describe('deleteEvent', () => {
  it("deletes the user's own event", async () => {
    const { id } = await db.event.create({ data: { ...input, userId: ann } });

    expect(await deleteEvent({ id })).toEqual({ result: { data: undefined } });
    expect(await db.event.count()).toBe(0);
  });

  it("returns NOT_FOUND for another user's event and keeps it", async () => {
    const { id } = await db.event.create({ data: { ...input, userId: bob } });

    expect(await deleteEvent({ id })).toMatchObject({ error: { data: { code: 'NOT_FOUND' } } });
    expect(await db.event.count()).toBe(1);
  });
});
