import { format } from 'date-fns';
// `nuqs/server` has no 'use client' marker, so these parsers work in server and client code alike.
import { createLoader, createParser } from 'nuqs/server';

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

/** A calendar month as `yyyy-MM`; anything else in the URL is ignored. */
export const parseAsMonth = createParser({
  parse: (value) => (MONTH_PATTERN.test(value) ? value : null),
  serialize: (value: string) => value,
});

export function toMonthParam(date: Date): string {
  return format(date, 'yyyy-MM');
}

export const calendarSearchParams = {
  month: parseAsMonth,
};

export const loadCalendarSearchParams = createLoader(calendarSearchParams);
