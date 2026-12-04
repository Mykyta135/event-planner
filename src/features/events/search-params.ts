import { format } from 'date-fns';
// `nuqs/server` has no 'use client' marker, so these parsers work in server and client code alike.
import {
  createLoader,
  createParser,
  createSerializer,
  type inferParserType,
  parseAsArrayOf,
  parseAsInteger,
  parseAsStringLiteral,
} from 'nuqs/server';
import { IMPORTANCE_LEVELS } from '@/features/events/importance';
import { SEARCH_QUERY_MAX_LENGTH } from '@/features/events/schemas';

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

/** A calendar month as `yyyy-MM`; anything else in the URL is ignored. */
export const parseAsMonth = createParser({
  parse: (value) => (MONTH_PATTERN.test(value) ? value : null),
  serialize: (value: string) => value,
});

export function toMonthParam(date: Date): string {
  return format(date, 'yyyy-MM');
}

// Not trimmed here: the search field is bound to this value, and trimming would eat the space the
// user just typed. The query trims it.
const parseAsSearchQuery = createParser({
  parse: (value) => (value.length <= SEARCH_QUERY_MAX_LENGTH ? value : null),
  serialize: (value: string) => value,
});

/** Search and importance filters, shared by the calendar and the list. */
export const eventFilterParsers = {
  q: parseAsSearchQuery.withDefault(''),
  importance: parseAsArrayOf(parseAsStringLiteral(IMPORTANCE_LEVELS)).withDefault([]),
};

export type EventFilters = inferParserType<typeof eventFilterParsers>;

/** Builds a link to another view that keeps the current filters. */
export const serializeEventFilters = createSerializer(eventFilterParsers);

export const EVENT_PERIODS = ['upcoming', 'past'] as const;

export type EventPeriod = (typeof EVENT_PERIODS)[number];

export const calendarSearchParams = {
  month: parseAsMonth,
  ...eventFilterParsers,
};

export const listSearchParams = {
  period: parseAsStringLiteral(EVENT_PERIODS).withDefault('upcoming'),
  page: parseAsInteger.withDefault(1),
  ...eventFilterParsers,
};

export const loadCalendarSearchParams = createLoader(calendarSearchParams);

export const loadListSearchParams = createLoader(listSearchParams);
