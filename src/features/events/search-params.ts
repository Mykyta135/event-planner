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
import { CALENDAR_VIEWS, isCalendarDay } from '@/features/events/calendar-period';
import { IMPORTANCE_LEVELS } from '@/features/events/importance';
import { SEARCH_QUERY_MAX_LENGTH } from '@/features/events/schemas';

/** A calendar day as `yyyy-MM-dd`; anything else in the URL is ignored. */
const parseAsCalendarDay = createParser({
  parse: (value) => (isCalendarDay(value) ? value : null),
  serialize: (value: string) => value,
});

/** The browser's local day, the way the calendar shows it. */
export function toDayParam(date: Date): string {
  return format(date, 'yyyy-MM-dd');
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
  view: parseAsStringLiteral(CALENDAR_VIEWS).withDefault('month'),
  date: parseAsCalendarDay,
  ...eventFilterParsers,
};

export const listSearchParams = {
  period: parseAsStringLiteral(EVENT_PERIODS).withDefault('upcoming'),
  page: parseAsInteger.withDefault(1),
  ...eventFilterParsers,
};

export const loadCalendarSearchParams = createLoader(calendarSearchParams);

export const loadListSearchParams = createLoader(listSearchParams);
