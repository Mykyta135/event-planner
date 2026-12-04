'use client';

import AddIcon from '@mui/icons-material/Add';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import SearchOffIcon from '@mui/icons-material/SearchOff';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import LinearProgress from '@mui/material/LinearProgress';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import Pagination from '@mui/material/Pagination';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import { svgIconClasses } from '@mui/material/SvgIcon';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import { format, isSameDay, isThisYear, isToday, isTomorrow, isYesterday, startOfDay } from 'date-fns';
import { useQueryStates } from 'nuqs';
import { useMemo, useState, useTransition } from 'react';
import { MessageCard } from '@/components/message-card';
import { EventDialog } from '@/features/events/components/event-dialog';
import { EventFilters } from '@/features/events/components/event-filters';
import { type EventFormTarget, nextFullHour } from '@/features/events/components/event-form-dialog';
import { EventDaysSkeleton } from '@/features/events/components/event-skeletons';
import { ImportanceChip } from '@/features/events/components/importance-chip';
import { ImportanceMark } from '@/features/events/components/importance-mark';
import { SeriesIcon } from '@/features/events/components/series-icon';
import { SharedIcon } from '@/features/events/components/shared-icon';
import type { EventItem, EventsPage } from '@/features/events/queries';
import { EVENT_PERIODS, type EventPeriod, listSearchParams } from '@/features/events/search-params';
import { useIsBrowser } from '@/lib/use-is-browser';

type EventListProps = EventsPage & {
  period: EventPeriod;
  /** Whether the event form offers reminder emails. */
  canRemind: boolean;
};

type DayGroup = { day: Date; events: EventItem[] };

const PERIOD_LABELS: Record<EventPeriod, string> = { upcoming: 'Upcoming', past: 'Past' };

/** Events arrive sorted, so a day's events are always next to each other. */
function groupByDay(events: EventItem[]): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const event of events) {
    const current = groups.at(-1);
    if (current && isSameDay(current.day, event.startsAt)) current.events.push(event);
    else groups.push({ day: startOfDay(event.startsAt), events: [event] });
  }
  return groups;
}

function dayName(day: Date): string {
  if (isToday(day)) return 'Today';
  if (isTomorrow(day)) return 'Tomorrow';
  if (isYesterday(day)) return 'Yesterday';
  return format(day, 'EEEE');
}

export function EventList({ events, page, pageCount, period, canRemind }: EventListProps) {
  const [dialog, setDialog] = useState<EventFormTarget | null>(null);
  const [isLoading, startLoading] = useTransition();
  const [{ q, importance }, setListState] = useQueryStates(listSearchParams, {
    shallow: false,
    startTransition: startLoading,
  });
  // Days are grouped and times shown in the browser's time zone, which the server can't know.
  const isBrowser = useIsBrowser();
  const groups = useMemo(() => groupByDay(events), [events]);
  const hasFilters = q !== '' || importance.length > 0;

  const newEvent = () => setDialog({ startsAt: nextFullHour() });

  return (
    <Stack spacing={2}>
      <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
        <Typography variant="h5" component="h1" sx={{ flexGrow: 1 }}>
          Events
        </Typography>
        <ToggleButtonGroup
          exclusive
          size="small"
          aria-label="Period"
          value={period}
          // Clicking the selected period again would clear it; one is always shown.
          onChange={(_, value: EventPeriod | null) => {
            if (value) void setListState({ period: value, page: null });
          }}
        >
          {EVENT_PERIODS.map((value) => (
            <ToggleButton key={value} value={value} sx={{ px: 1.5 }}>
              {PERIOD_LABELS[value]}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        <Button variant="contained" startIcon={<AddIcon />} onClick={newEvent}>
          New event
        </Button>
      </Stack>

      <EventFilters startTransition={startLoading} />

      <Box sx={{ position: 'relative' }}>
        {isLoading && (
          <LinearProgress sx={{ position: 'absolute', inset: '0 0 auto', zIndex: 1, borderRadius: 1 }} />
        )}
        {!isBrowser ? (
          <EventDaysSkeleton />
        ) : events.length === 0 ? (
          <EmptyState
            hasFilters={hasFilters}
            period={period}
            onClearFilters={() => void setListState({ q: null, importance: null, page: null })}
            onCreate={newEvent}
          />
        ) : (
          <Stack spacing={3}>
            {groups.map(({ day, events: dayEvents }) => (
              <Box component="section" key={day.toISOString()}>
                <Typography
                  variant="subtitle1"
                  component="h2"
                  sx={{ display: 'flex', gap: 1, alignItems: 'baseline', mb: 1, fontWeight: 700 }}
                >
                  {dayName(day)}
                  <Box component="span" sx={{ color: 'text.secondary', fontWeight: 400 }}>
                    {format(day, isThisYear(day) ? 'd MMMM' : 'd MMMM yyyy')}
                  </Box>
                </Typography>
                <Paper variant="outlined">
                  <List disablePadding>
                    {dayEvents.map((event, index) => (
                      <ListItemButton
                        key={event.id}
                        divider={index < dayEvents.length - 1}
                        onClick={() => setDialog({ event })}
                        sx={{
                          gap: 2,
                          py: 1.5,
                          // The chevron says "opens"; it appears where a pointer or keyboard focus is.
                          [`&:hover .${svgIconClasses.root}, &.Mui-focusVisible .${svgIconClasses.root}`]: {
                            opacity: 1,
                          },
                        }}
                      >
                        <EventTime event={event} />
                        <ListItemText
                          primary={
                            <>
                              <ImportanceMark importance={event.importance}>{event.title}</ImportanceMark>
                              {event.series && <SeriesIcon />}
                              <SharedIcon ownerName={event.sharedBy} />
                            </>
                          }
                          secondary={
                            event.sharedBy
                              ? [`Shared by ${event.sharedBy}`, event.description].filter(Boolean).join(' · ')
                              : event.description
                          }
                          slotProps={{ primary: { noWrap: true }, secondary: { noWrap: true } }}
                          sx={{ minWidth: 0, my: 0 }}
                        />
                        <ImportanceChip importance={event.importance} />
                        {/* Phones have no hover, so the chevron would only take width from the title there. */}
                        <ChevronRightIcon
                          aria-hidden
                          sx={{
                            display: { xs: 'none', sm: 'block' },
                            color: 'primary.main',
                            opacity: 0,
                            mr: -0.5,
                          }}
                        />
                      </ListItemButton>
                    ))}
                  </List>
                </Paper>
              </Box>
            ))}
          </Stack>
        )}
      </Box>

      {pageCount > 1 && (
        <Pagination
          count={pageCount}
          page={page}
          onChange={(_, value) => void setListState({ page: value }, { history: 'push', scroll: true })}
          sx={{ alignSelf: 'center' }}
        />
      )}

      {dialog && <EventDialog {...dialog} canRemind={canRemind} onClose={() => setDialog(null)} />}
    </Stack>
  );
}

/**
 * The start over the end, or "All day". Read like a timetable: the start is the first thing the eye
 * scans down. An end on a later day shows its date instead of its time.
 */
function EventTime({ event: { startsAt, endsAt, isAllDay } }: { event: EventItem }) {
  return (
    <Box
      component="time"
      dateTime={startsAt.toISOString()}
      sx={{ width: 64, flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}
    >
      <Typography sx={{ fontSize: '1.0625rem', fontWeight: 700 }}>
        {isAllDay ? 'All day' : format(startsAt, 'HH:mm')}
      </Typography>
      {endsAt && !isAllDay && (
        <Typography variant="body2" color="text.secondary">
          {format(endsAt, isSameDay(startsAt, endsAt) ? 'HH:mm' : 'd MMM')}
        </Typography>
      )}
    </Box>
  );
}

type EmptyStateProps = {
  hasFilters: boolean;
  period: EventPeriod;
  onClearFilters: () => void;
  onCreate: () => void;
};

function EmptyState({ hasFilters, period, onClearFilters, onCreate }: EmptyStateProps) {
  const Icon = hasFilters ? SearchOffIcon : EventAvailableIcon;
  const [title, hint] = hasFilters
    ? ['No events match', 'Try another keyword or importance level.']
    : period === 'upcoming'
      ? ['No upcoming events', 'Plan your next one and it will show up here.']
      : ['No past events', 'Events move here once they are over.'];

  return (
    <MessageCard
      icon={Icon}
      title={title}
      hint={hint}
      action={
        hasFilters ? (
          <Button variant="outlined" onClick={onClearFilters}>
            Clear filters
          </Button>
        ) : (
          period === 'upcoming' && (
            <Button variant="outlined" startIcon={<AddIcon />} onClick={onCreate}>
              New event
            </Button>
          )
        )
      }
    />
  );
}
