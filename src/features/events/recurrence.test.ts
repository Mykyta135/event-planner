import { describe, expect, it } from 'vitest';
import {
  isTimeZone,
  MAX_OCCURRENCES,
  occurrencesOf,
  type RecurrenceRule,
  shiftedFirstOccurrence,
} from '@/features/events/recurrence';

const weekly: RecurrenceRule = {
  frequency: 'WEEKLY',
  interval: 1,
  until: '2026-12-31',
  timeZone: 'Europe/Kyiv',
};

function startsOf(occurrences: { startsAt: Date }[]) {
  return occurrences.map(({ startsAt }) => startsAt.toISOString());
}

describe('occurrencesOf', () => {
  it('repeats weekly up to and including the last day', () => {
    const first = { startsAt: new Date('2026-12-03T08:00:00Z'), endsAt: new Date('2026-12-03T09:30:00Z') };

    const occurrences = occurrencesOf(first, weekly);

    expect(startsOf(occurrences)).toEqual([
      '2026-12-03T08:00:00.000Z',
      '2026-12-10T08:00:00.000Z',
      '2026-12-17T08:00:00.000Z',
      '2026-12-24T08:00:00.000Z',
      '2026-12-31T08:00:00.000Z',
    ]);
    expect(occurrences[4]?.endsAt).toEqual(new Date('2026-12-31T09:30:00Z'));
  });

  it('keeps the local time of day across a DST change', () => {
    // Kyiv leaves summer time (UTC+3 → UTC+2) on 25 October 2026: 10:00 local moves from 07:00 to 08:00 UTC.
    const first = { startsAt: new Date('2026-10-20T07:00:00Z'), endsAt: null };

    const occurrences = occurrencesOf(first, { ...weekly, until: '2026-10-27' });

    expect(startsOf(occurrences)).toEqual(['2026-10-20T07:00:00.000Z', '2026-10-27T08:00:00.000Z']);
    expect(occurrences[1]?.endsAt).toBeNull();
  });

  it('keeps an all-day event on whole local days', () => {
    // 25 October, the day Kyiv leaves summer time: its midnight is UTC+3, the next one UTC+2.
    const first = { startsAt: new Date('2026-10-24T21:00:00Z'), endsAt: new Date('2026-10-25T22:00:00Z') };

    const [, second] = occurrencesOf(first, { ...weekly, frequency: 'DAILY', until: '2026-10-26' });

    expect(second).toEqual({
      startsAt: new Date('2026-10-25T22:00:00Z'),
      endsAt: new Date('2026-10-26T22:00:00Z'),
    });
  });

  it('clamps a monthly series on the 31st to shorter months, then returns to the 31st', () => {
    const first = { startsAt: new Date('2027-01-31T10:00:00Z'), endsAt: null };

    const occurrences = occurrencesOf(first, {
      frequency: 'MONTHLY',
      interval: 1,
      until: '2027-04-30',
      timeZone: 'UTC',
    });

    expect(startsOf(occurrences)).toEqual([
      '2027-01-31T10:00:00.000Z',
      '2027-02-28T10:00:00.000Z',
      '2027-03-31T10:00:00.000Z',
      '2027-04-30T10:00:00.000Z',
    ]);
  });

  it('skips by the interval', () => {
    const first = { startsAt: new Date('2026-12-01T10:00:00Z'), endsAt: null };

    const occurrences = occurrencesOf(first, {
      ...weekly,
      frequency: 'DAILY',
      interval: 10,
      timeZone: 'UTC',
    });

    expect(startsOf(occurrences)).toEqual([
      '2026-12-01T10:00:00.000Z',
      '2026-12-11T10:00:00.000Z',
      '2026-12-21T10:00:00.000Z',
      '2026-12-31T10:00:00.000Z',
    ]);
  });

  it('stops one past the maximum, so a caller can tell the rule goes over', () => {
    const first = { startsAt: new Date('2026-01-01T10:00:00Z'), endsAt: null };

    const occurrences = occurrencesOf(first, { ...weekly, frequency: 'DAILY', until: '2099-01-01' });

    expect(occurrences).toHaveLength(MAX_OCCURRENCES + 1);
  });

  it('has nothing when the last day is before the first start', () => {
    const first = { startsAt: new Date('2026-12-03T08:00:00Z'), endsAt: null };

    expect(occurrencesOf(first, { ...weekly, until: '2026-12-02' })).toEqual([]);
  });
});

describe('shiftedFirstOccurrence', () => {
  it('moves the first event by the days the edited one moved, at its new time and length', () => {
    // The series starts Thursday 3 December; its 10 December event moves to Friday 11th, 18:00–20:00 Kyiv.
    const first = shiftedFirstOccurrence(
      new Date('2026-12-03T08:00:00Z'),
      new Date('2026-12-10T08:00:00Z'),
      { startsAt: new Date('2026-12-11T16:00:00Z'), endsAt: new Date('2026-12-11T18:00:00Z') },
      'Europe/Kyiv',
    );

    expect(first).toEqual({
      startsAt: new Date('2026-12-04T16:00:00Z'),
      endsAt: new Date('2026-12-04T18:00:00Z'),
    });
  });
});

describe('isTimeZone', () => {
  it.each(['Europe/Kyiv', 'Europe/Kiev', 'America/New_York', 'UTC'])('accepts %s', (name) => {
    expect(isTimeZone(name)).toBe(true);
  });

  it.each(['', 'Mars/Olympus', 'Europe/Kyiv; DROP TABLE'])('rejects %j', (name) => {
    expect(isTimeZone(name)).toBe(false);
  });
});
