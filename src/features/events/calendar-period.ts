export const CALENDAR_VIEWS = ['month', 'week', 'day'] as const;

export type CalendarView = (typeof CALENDAR_VIEWS)[number];

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function parseDay(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

function formatDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Whether `value` is a real calendar day written as `yyyy-MM-dd` (so not 2026-02-30). */
export function isCalendarDay(value: string): boolean {
  return DAY_PATTERN.test(value) && formatDay(parseDay(value)) === value;
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * MS_PER_DAY);
}

export type CalendarPeriod = {
  /** `yyyy-MM-dd` of the period's first day: the same day the calendar reports when it shows it. */
  firstDay: string;
  /** The period as UTC midnights, end exclusive. */
  start: Date;
  end: Date;
};

/**
 * The month, week or day a calendar view shows around `day` (`yyyy-MM-dd`). Weeks start on Sunday,
 * as the calendar's locale does. Pure date arithmetic in UTC, so it gives the same answer on the
 * server and in any browser.
 */
export function calendarPeriod(view: CalendarView, day: string): CalendarPeriod {
  const date = parseDay(day);
  let start: Date;
  let end: Date;
  switch (view) {
    case 'month':
      start = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
      end = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1));
      break;
    case 'week':
      start = addDays(date, -date.getUTCDay());
      end = addDays(start, 7);
      break;
    case 'day':
      start = date;
      end = addDays(start, 1);
      break;
  }
  return { firstDay: formatDay(start), start, end };
}
