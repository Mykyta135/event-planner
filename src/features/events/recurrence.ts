import { Temporal } from 'temporal-polyfill';
import { Frequency } from '@/generated/prisma/enums';

/** A year of daily events; also what keeps one series well inside the per-user event cap. */
export const MAX_OCCURRENCES = 366;

export const MAX_REPEAT_INTERVAL = 30;

export const FREQUENCIES = Object.values(Frequency);

type FrequencyDisplay = {
  label: string;
  /** What "every 1" and "every 2" count in the form. */
  unitLabels: readonly [string, string];
  /** The Temporal unit the occurrences step by. */
  unit: 'days' | 'weeks' | 'months' | 'years';
};

export const FREQUENCY_DISPLAY = {
  DAILY: { label: 'Daily', unitLabels: ['day', 'days'], unit: 'days' },
  WEEKLY: { label: 'Weekly', unitLabels: ['week', 'weeks'], unit: 'weeks' },
  MONTHLY: { label: 'Monthly', unitLabels: ['month', 'months'], unit: 'months' },
  YEARLY: { label: 'Yearly', unitLabels: ['year', 'years'], unit: 'years' },
} as const satisfies Record<Frequency, FrequencyDisplay>;

export type RecurrenceRule = {
  frequency: Frequency;
  interval: number;
  /** The last day (`yyyy-MM-dd`, in `timeZone`) an occurrence may start on. */
  until: string;
  /** IANA name, such as the browser's own. */
  timeZone: string;
};

export type Occurrence = { startsAt: Date; endsAt: Date | null };

/** The zone a series made in this browser is counted in. */
export function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

function inZone(moment: Date, timeZone: string): Temporal.ZonedDateTime {
  return Temporal.Instant.fromEpochMilliseconds(moment.getTime()).toZonedDateTimeISO(timeZone);
}

/**
 * Accepts every name the generator can use. `Intl.supportedValuesOf('timeZone')` is not enough: it
 * lists only canonical names, and Node 22 has neither `UTC` nor `Europe/Kyiv` there.
 */
export function isTimeZone(name: string): boolean {
  try {
    inZone(new Date(), name);
    return true;
  } catch {
    return false;
  }
}

function toDate(moment: Temporal.ZonedDateTime): Date {
  return new Date(moment.epochMilliseconds);
}

/** Wall-clock length, so an all-day event's end lands on a local midnight wherever it is moved. */
function lengthOf({ startsAt, endsAt }: Occurrence, timeZone: string): Temporal.Duration | null {
  return endsAt && inZone(startsAt, timeZone).until(inZone(endsAt, timeZone), { largestUnit: 'days' });
}

/**
 * The first event of a series once one of its events is edited from `editedFrom` to `edited`: it
 * moves by as many days and takes the edited time of day and length.
 */
export function shiftedFirstOccurrence(
  seriesStart: Date,
  editedFrom: Date,
  edited: Occurrence,
  timeZone: string,
): Occurrence {
  const editedStart = inZone(edited.startsAt, timeZone);
  const { days } = inZone(editedFrom, timeZone).toPlainDate().until(editedStart.toPlainDate());
  const start = inZone(seriesStart, timeZone)
    .toPlainDate()
    .add({ days })
    .toZonedDateTime({ timeZone, plainTime: editedStart.toPlainTime() });
  const length = lengthOf(edited, timeZone);
  return { startsAt: toDate(start), endsAt: length && toDate(start.add(length)) };
}

/**
 * The series that starts with `first`, in order. Dates are counted in the rule's time zone, so 10:00
 * stays 10:00 across DST and an all-day event stays on local midnights. Each occurrence is counted
 * from the first, so a monthly series on the 31st falls on the last day of shorter months and comes
 * back to the 31st after them. Stops one past `MAX_OCCURRENCES`, so a caller can tell a rule goes over.
 */
export function occurrencesOf(first: Occurrence, rule: RecurrenceRule): Occurrence[] {
  const start = inZone(first.startsAt, rule.timeZone);
  const length = lengthOf(first, rule.timeZone);
  const until = Temporal.PlainDate.from(rule.until);
  const unit = FREQUENCY_DISPLAY[rule.frequency].unit;

  const occurrences: Occurrence[] = [];
  for (let index = 0; occurrences.length <= MAX_OCCURRENCES; index++) {
    const occurrence = start.add({ [unit]: index * rule.interval });
    if (Temporal.PlainDate.compare(occurrence.toPlainDate(), until) > 0) break;
    occurrences.push({ startsAt: toDate(occurrence), endsAt: length && toDate(occurrence.add(length)) });
  }
  return occurrences;
}
