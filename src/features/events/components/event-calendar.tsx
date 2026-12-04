'use client';

import '@fullcalendar/react/skeleton.css';
import '@fullcalendar/react/themes/breezy/theme.css';
// The palette supplies the neutral shades; primary, text and borders are pointed at MUI tokens below.
import '@fullcalendar/react/themes/breezy/palettes/indigo.css';
import FullCalendar, { type EventInput, useCalendarController } from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/react/daygrid';
import interactionPlugin from '@fullcalendar/react/interaction';
import breezyThemePlugin from '@fullcalendar/react/themes/breezy';
import AddIcon from '@mui/icons-material/Add';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import LinearProgress from '@mui/material/LinearProgress';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import { useTheme } from '@mui/material/styles';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { format, isSameMonth, setHours } from 'date-fns';
import { useQueryState, useQueryStates } from 'nuqs';
import { useMemo, useState, useTransition } from 'react';
import { EmptyMonthNotice } from '@/features/events/components/empty-month-notice';
import { EventFilters } from '@/features/events/components/event-filters';
import {
  EventFormDialog,
  type EventFormTarget,
  nextFullHour,
} from '@/features/events/components/event-form-dialog';
import { CALENDAR_HEIGHT, CalendarGridSkeleton } from '@/features/events/components/event-skeletons';
import { ImportanceMark } from '@/features/events/components/importance-mark';
import type { EventItem } from '@/features/events/queries';
import { eventFilterParsers, parseAsMonth, toMonthParam } from '@/features/events/search-params';
import { useIsBrowser } from '@/lib/use-is-browser';

type EventCalendarProps = {
  events: EventItem[];
  /** `yyyy-MM`, the month the server loaded events for. */
  month: string;
};

const DEFAULT_START_HOUR = 9;
const DAY_CELL_CLASS = 'calendar-day';
const EVENT_CLASS = 'calendar-event';

export function EventCalendar({ events, month }: EventCalendarProps) {
  const controller = useCalendarController();
  // A phone-width day cell fits about eight characters; the title matters more than the time.
  const isCompact = useMediaQuery(useTheme().breakpoints.down('sm'));
  const [dialog, setDialog] = useState<EventFormTarget | null>(null);
  const [isLoading, startLoading] = useTransition();
  // Replace, not push: the back button would change the URL but not the calendar.
  const [, setMonth] = useQueryState(
    'month',
    parseAsMonth.withOptions({ shallow: false, history: 'replace', startTransition: startLoading }),
  );
  const isBrowser = useIsBrowser();
  const [{ q, importance }, setFilters] = useQueryStates(eventFilterParsers, {
    shallow: false,
    history: 'replace',
    startTransition: startLoading,
  });

  const eventsById = useMemo(() => new Map(events.map((event) => [event.id, event])), [events]);
  const calendarEvents = useMemo(
    () =>
      events.map((event): EventInput => ({
        id: event.id,
        title: event.title,
        start: event.startsAt,
      })),
    [events],
  );
  const shownMonthStart = controller.view?.currentStart;
  // Judged only once the server has answered for the month on screen, or it would flash while paging.
  const isMonthEmpty =
    !isLoading &&
    shownMonthStart !== undefined &&
    toMonthParam(shownMonthStart) === month &&
    !events.some((event) => isSameMonth(event.startsAt, shownMonthStart));

  return (
    <Stack spacing={2}>
      <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
        <Typography variant="h5" component="h1" sx={{ flexGrow: 1, minWidth: 'max-content' }}>
          {shownMonthStart ? (
            <>
              {format(shownMonthStart, 'MMMM')}{' '}
              <Box component="span" sx={{ fontWeight: 300, color: 'text.secondary' }}>
                {format(shownMonthStart, 'yyyy')}
              </Box>
            </>
          ) : (
            // Holds the line height until the calendar reports its month.
            ' '
          )}
        </Typography>
        <Stack direction="row" sx={{ alignItems: 'center', gap: 0.5 }}>
          <IconButton aria-label="Previous month" onClick={() => controller.prev()}>
            <ChevronLeftIcon />
          </IconButton>
          <Button color="inherit" variant="outlined" onClick={() => controller.today()}>
            Today
          </Button>
          <IconButton aria-label="Next month" onClick={() => controller.next()}>
            <ChevronRightIcon />
          </IconButton>
        </Stack>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => setDialog({ startsAt: nextFullHour() })}
        >
          New event
        </Button>
      </Stack>

      <EventFilters startTransition={startLoading} />

      {isMonthEmpty && (
        <EmptyMonthNotice
          monthName={format(shownMonthStart, 'MMMM')}
          hasFilters={q !== '' || importance.length > 0}
          onClearFilters={() => void setFilters({ q: null, importance: null })}
        />
      )}

      <Paper
        variant="outlined"
        sx={(theme) => ({
          position: 'relative',
          overflow: 'hidden',
          [`& .${DAY_CELL_CLASS}`]: { position: 'relative', cursor: 'pointer' },
          // No fill: the event content draws importance as a marker, so only what matters is coloured.
          [`& .${EVENT_CLASS}`]: { backgroundColor: 'transparent', borderColor: 'transparent' },
          // Clicking a day creates an event there; on hover the day says so. Touch screens skip it.
          '@media (hover: hover)': {
            [`& .${DAY_CELL_CLASS}:hover`]: {
              backgroundColor: theme.alpha(theme.palette.primary.main, 0.06),
            },
            [`& .${DAY_CELL_CLASS}:hover::after`]: {
              content: '"+"',
              position: 'absolute',
              top: 6,
              right: 6,
              width: 24,
              height: 24,
              display: 'grid',
              placeItems: 'center',
              borderRadius: 1,
              fontWeight: 700,
              color: theme.palette.primary.contrastText,
              backgroundColor: theme.palette.primary.main,
              pointerEvents: 'none',
            },
          },
          // The font's default "1" has no flag, so day numbers like 11 would read as "ll".
          fontVariantNumeric: 'tabular-nums',
          // FullCalendar's theme reads these; pointing them at the MUI tokens keeps a single palette.
          '--fc-breezy-primary': 'var(--mui-palette-primary-main)',
          '--fc-breezy-primary-over': 'var(--mui-palette-primary-dark)',
          '--fc-breezy-background': 'var(--mui-palette-background-paper)',
          '--fc-breezy-foreground': 'var(--mui-palette-text-primary)',
          '--fc-breezy-strong-foreground': 'var(--mui-palette-text-primary)',
          '--fc-breezy-muted-foreground': 'var(--mui-palette-text-secondary)',
          '--fc-breezy-border': 'var(--mui-palette-divider)',
        })}
      >
        {isLoading && <LinearProgress sx={{ position: 'absolute', inset: '0 0 auto', zIndex: 1 }} />}
        {isBrowser ? (
          <FullCalendar
            controller={controller}
            plugins={[dayGridPlugin, interactionPlugin, breezyThemePlugin]}
            initialView="dayGridMonth"
            initialDate={`${month}-01`}
            headerToolbar={false}
            borderless
            height={CALENDAR_HEIGHT}
            fixedWeekCount={false}
            dayCellClass={DAY_CELL_CLASS}
            eventClass={EVENT_CLASS}
            dayMaxEvents
            // Block, not the theme's dot style for timed events: the content spans the cell's width.
            eventDisplay="block"
            displayEventTime={!isCompact}
            eventTimeFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
            events={calendarEvents}
            eventContent={({ event: shown, timeText }) => (
              <Box
                sx={{
                  px: 0.5,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  color: 'text.primary',
                  borderRadius: 0.5,
                  '&:hover': { bgcolor: 'action.hover' },
                }}
              >
                {timeText && (
                  <Box
                    component="span"
                    sx={{ mr: 0.5, color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}
                  >
                    {timeText}
                  </Box>
                )}
                <ImportanceMark importance={eventsById.get(shown.id)?.importance ?? 'NORMAL'}>
                  {shown.title}
                </ImportanceMark>
              </Box>
            )}
            datesSet={({ view }) => {
              const visibleMonth = toMonthParam(view.currentStart);
              if (visibleMonth !== month) void setMonth(visibleMonth);
            }}
            dateClick={({ date }) => setDialog({ startsAt: setHours(date, DEFAULT_START_HOUR) })}
            eventClick={({ event: clicked }) => {
              const event = eventsById.get(clicked.id);
              if (event) setDialog({ event });
            }}
          />
        ) : (
          <CalendarGridSkeleton />
        )}
      </Paper>

      {dialog && <EventFormDialog {...dialog} onClose={() => setDialog(null)} />}
    </Stack>
  );
}
