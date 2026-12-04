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
import { listEventsInRange, listEventsPage } from '@/features/events/queries';
import { MAX_EVENTS_PER_USER } from '@/features/events/schemas';
import {
  listEventShares,
  removeSharedEvent,
  shareEvent,
  unshareEvent,
} from '@/features/events/sharing-actions';
import { MAX_SHARES_PER_EVENT } from '@/features/events/sharing-schemas';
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

const weekly = { frequency: 'WEEKLY' as const, interval: 1, until: '2026-12-31', timeZone: 'Europe/Kyiv' };

const noFilters = { q: '', importance: [] };

const BOB_EMAIL = 'bob@example.com';

let ann: string;
let bob: string;

function signIn(userId: string) {
  auth.mockResolvedValue(sessionFor(userId));
}

async function verify(userId: string) {
  await db.user.update({ where: { id: userId }, data: { emailVerifiedAt: new Date() } });
}

async function createAnnEvent(title = 'Dentist') {
  return db.event.create({ data: { ...fields, title, userId: ann }, select: { id: true } });
}

/** Ann's weekly series of four events, oldest first. */
async function createAnnSeries() {
  signIn(ann);
  await createEvent({ ...fields, recurrence: weekly });
  return db.event.findMany({ where: { userId: ann }, orderBy: { startsAt: 'asc' }, select: { id: true } });
}

async function shareWithBob(eventId: string, scope: 'event' | 'series' = 'event') {
  signIn(ann);
  const response = await shareEvent({ eventId, email: BOB_EMAIL, scope });
  signIn(bob);
  return response;
}

async function titlesBobSees() {
  signIn(bob);
  const inRange = await listEventsInRange('month', '2026-12-01', noFilters);
  const { events: past } = await listEventsPage({ ...noFilters, period: 'past', page: 1 });
  const { events: upcoming } = await listEventsPage({ ...noFilters, period: 'upcoming', page: 1 });
  return { inRange: inRange.map((event) => event.title), listed: [...past, ...upcoming].map((e) => e.title) };
}

beforeEach(async () => {
  ann = await createTestUser('Ann');
  bob = await createTestUser('Bob');
  await verify(bob);
});

describe('reading shared events', () => {
  it('shows an event shared with the verified email in the calendar and the list, marked with the owner', async () => {
    const { id } = await createAnnEvent();
    await createAnnEvent('Not shared');
    await db.event.create({ data: { ...fields, title: "Bob's own", userId: bob } });

    expect(await shareWithBob(id)).toMatchObject({ result: { data: [BOB_EMAIL] } });

    const inRange = await listEventsInRange('month', '2026-12-01', noFilters);
    expect(inRange.map(({ title, sharedBy }) => [title, sharedBy])).toEqual([
      ['Dentist', 'Ann'],
      ["Bob's own", null],
    ]);
    expect(inRange[0]).not.toHaveProperty('userId');
    expect((await titlesBobSees()).listed).toEqual(['Dentist', "Bob's own"]);
  });

  it("doesn't show the owner's reminder to the recipient", async () => {
    signIn(ann);
    await createEvent({ ...fields, remindBefore: 60, recurrence: null });
    const { id } = await db.event.findFirstOrThrow({ where: { remindBefore: 60 } });
    await shareWithBob(id);

    expect(await listEventsInRange('month', '2026-12-01', noFilters)).toMatchObject([{ remindBefore: null }]);
  });

  it('applies the keyword and importance filters to shared events too', async () => {
    const { id } = await createAnnEvent();
    await shareWithBob(id);

    const matching = await listEventsInRange('month', '2026-12-01', { q: 'dent', importance: ['IMPORTANT'] });
    const other = await listEventsInRange('month', '2026-12-01', { q: '', importance: ['CRITICAL'] });

    expect(matching).toHaveLength(1);
    expect(other).toHaveLength(0);
  });

  it('hides it from an unverified account with the same email', async () => {
    await db.user.update({ where: { id: bob }, data: { emailVerifiedAt: null } });
    const { id } = await createAnnEvent();
    await shareWithBob(id);

    expect(await titlesBobSees()).toEqual({ inRange: [], listed: [] });
  });

  it('shows it once the recipient verifies', async () => {
    await db.user.update({ where: { id: bob }, data: { emailVerifiedAt: null } });
    const { id } = await createAnnEvent();
    await shareWithBob(id);
    await verify(bob);

    expect((await titlesBobSees()).inRange).toEqual(['Dentist']);
  });
});

describe('a recipient', () => {
  it.each([
    ['update', (id: string) => updateEvent({ ...fields, id, title: 'Hijacked' })],
    [
      'reschedule',
      (id: string) =>
        rescheduleEvent({ id, startsAt: new Date('2026-12-11T09:00:00Z'), endsAt: null, isAllDay: false }),
    ],
    [
      'edit the series of',
      (id: string) => updateEventSeries({ ...fields, id, title: 'Hijacked', recurrence: null }),
    ],
    ['delete', (id: string) => deleteEvent({ id })],
    ['delete the series of', (id: string) => deleteEventSeries({ id })],
  ])('gets NOT_FOUND trying to %s a shared event', async (_, act) => {
    const [first] = await createAnnSeries();
    const id = first?.id ?? '';
    await shareWithBob(id, 'series');

    expect(await act(id)).toMatchObject({ error: { data: { code: 'NOT_FOUND' } } });
    expect(await db.event.findUniqueOrThrow({ where: { id } })).toMatchObject({
      title: 'Dentist',
      startsAt: fields.startsAt,
    });
  });

  it("can't share it on, list or remove its shares", async () => {
    const { id } = await createAnnEvent();
    await shareWithBob(id);

    const notFound = { error: { data: { code: 'NOT_FOUND' } } };
    expect(await shareEvent({ eventId: id, email: 'carol@example.com', scope: 'event' })).toMatchObject(
      notFound,
    );
    expect(await listEventShares({ eventId: id })).toMatchObject(notFound);
    expect(await unshareEvent({ eventId: id, email: BOB_EMAIL, scope: 'event' })).toMatchObject(notFound);
    expect(await db.eventShare.count()).toBe(1);
  });

  it('removes it from their own calendar only', async () => {
    const { id } = await createAnnEvent();
    await shareWithBob(id);
    signIn(ann);
    await shareEvent({ eventId: id, email: 'carol@example.com', scope: 'event' });
    signIn(bob);

    expect(await removeSharedEvent({ eventId: id })).toEqual({ result: { data: undefined } });

    expect(await titlesBobSees()).toEqual({ inRange: [], listed: [] });
    signIn(ann);
    expect(await listEventShares({ eventId: id })).toEqual({ result: { data: ['carol@example.com'] } });
    expect(await db.event.count()).toBe(1);
  });

  it('gets NOT_FOUND removing an event not shared with them', async () => {
    const { id } = await createAnnEvent();
    signIn(bob);

    expect(await removeSharedEvent({ eventId: id })).toMatchObject({
      error: { data: { code: 'NOT_FOUND' } },
    });
  });

  it("can still create events up to the cap: shared events aren't counted", async () => {
    const { id } = await createAnnEvent();
    await shareWithBob(id);
    const own = Array.from({ length: MAX_EVENTS_PER_USER - 1 }, () => ({ ...fields, userId: bob }));
    await db.event.createMany({ data: own });

    expect(await createEvent({ ...fields, recurrence: null })).toHaveProperty('result');
  });
});

describe('shareEvent', () => {
  it('answers the same for an email without an account, normalised', async () => {
    const { id } = await createAnnEvent();
    signIn(ann);

    const response = await shareEvent({ eventId: id, email: '  Nobody@Example.com ', scope: 'event' });

    expect(response).toEqual({ result: { data: ['nobody@example.com'] } });
  });

  it('is idempotent for an email already shared with', async () => {
    const { id } = await createAnnEvent();
    await shareWithBob(id);

    expect(await shareWithBob(id)).toEqual({ result: { data: [BOB_EMAIL] } });
    expect(await db.eventShare.count()).toBe(1);
  });

  it("refuses the owner's own email", async () => {
    const { id } = await createAnnEvent();
    signIn(ann);

    const response = await shareEvent({ eventId: id, email: 'ANN@example.com', scope: 'event' });

    expect(response).toMatchObject({ error: { data: { code: 'BAD_REQUEST' } } });
    expect(await db.eventShare.count()).toBe(0);
  });

  it(`refuses share number ${MAX_SHARES_PER_EVENT + 1} of an event`, async () => {
    const { id } = await createAnnEvent();
    const emails = Array.from({ length: MAX_SHARES_PER_EVENT }, (_, index) => `guest${index}@example.com`);
    await db.eventShare.createMany({ data: emails.map((email) => ({ eventId: id, email })) });
    signIn(ann);

    const response = await shareEvent({ eventId: id, email: BOB_EMAIL, scope: 'event' });

    expect(response).toMatchObject({ error: { data: { code: 'FORBIDDEN' } } });
    expect(await db.eventShare.count()).toBe(MAX_SHARES_PER_EVENT);
  });

  it('returns TOO_MANY_REQUESTS once the owner has shared too often', async () => {
    const { id } = await createAnnEvent();
    signIn(ann);
    const responses = [];
    for (let index = 0; index < 31; index += 1) {
      responses.push(await shareEvent({ eventId: id, email: BOB_EMAIL, scope: 'event' }));
    }

    expect(responses.at(-2)).toHaveProperty('result');
    expect(responses.at(-1)).toMatchObject({ error: { data: { code: 'TOO_MANY_REQUESTS' } } });
  });

  it('returns UNAUTHORIZED without a session', async () => {
    const { id } = await createAnnEvent();
    auth.mockResolvedValue(null);

    const response = await shareEvent({ eventId: id, email: BOB_EMAIL, scope: 'event' });

    expect(response).toMatchObject({ error: { data: { code: 'UNAUTHORIZED' } } });
  });
});

describe('sharing a series', () => {
  it('shares one event, or every event in the series', async () => {
    const [first, second] = await createAnnSeries();
    await shareWithBob(second?.id ?? '');
    expect((await titlesBobSees()).inRange).toEqual(['Dentist']);

    await shareWithBob(first?.id ?? '', 'series');
    expect((await titlesBobSees()).inRange).toHaveLength(4);
  });

  it('keeps series-wide shares when all events are edited, and drops single-event ones', async () => {
    const [first, second] = await createAnnSeries();
    await shareWithBob(first?.id ?? '', 'series');
    signIn(ann);
    await shareEvent({ eventId: second?.id ?? '', email: 'carol@example.com', scope: 'event' });

    await updateEventSeries({
      ...fields,
      id: first?.id ?? '',
      title: 'Physio',
      recurrence: { ...weekly, until: '2027-01-07' },
    });

    // Five events now, to 7 January.
    expect(new Set((await titlesBobSees()).listed)).toEqual(new Set(['Physio']));
    expect(await db.eventShare.count({ where: { email: BOB_EMAIL } })).toBe(5);
    expect(await db.eventShare.count({ where: { email: 'carol@example.com' } })).toBe(0);
  });

  it('keeps the shares of a lone event that becomes a series', async () => {
    const { id } = await createAnnEvent();
    await shareWithBob(id);
    signIn(ann);

    await updateEventSeries({ ...fields, id, recurrence: weekly });

    expect((await titlesBobSees()).inRange).toHaveLength(4);
  });

  it('unshares one event or the whole series', async () => {
    const [first, second] = await createAnnSeries();
    await shareWithBob(first?.id ?? '', 'series');
    signIn(ann);

    await unshareEvent({ eventId: second?.id ?? '', email: BOB_EMAIL, scope: 'event' });
    expect(await db.eventShare.count()).toBe(3);

    expect(await unshareEvent({ eventId: first?.id ?? '', email: BOB_EMAIL, scope: 'series' })).toEqual({
      result: { data: [] },
    });
    expect(await db.eventShare.count()).toBe(0);
  });
});
