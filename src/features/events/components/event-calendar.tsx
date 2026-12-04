'use client';

import '@fullcalendar/react/skeleton.css';
import '@fullcalendar/react/themes/breezy/theme.css';
// The palette supplies the neutral shades; primary, text and borders are pointed at MUI tokens below.
import '@fullcalendar/react/themes/breezy/palettes/indigo.css';
import FullCalendar, {
  type EventDropInfo,
  type EventInput,
  type EventResizeDoneInfo,
  useCalendarController,
} from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/react/daygrid';
import interactionPlugin from '@fullcalendar/react/interaction';
import breezyThemePlugin from '@fullcalendar/react/themes/breezy';
import timeGridPlugin from '@fullcalendar/react/timegrid';
import AddIcon from '@mui/icons-material/Add';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import LinearProgress from '@mui/material/LinearProgress';
import Paper from '@mui/material/Paper';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import { useTheme } from '@mui/material/styles';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { addDays, format, isSameMonth, isSameYear, setHours, startOfDay, subDays } from 'date-fns';
import { useQueryStates } from 'nuqs';
import { useMemo, useState, useTransition } from 'react';
import { rescheduleEvent } from '@/features/events/actions';
import { CALENDAR_VIEWS, type CalendarView } from '@/features/events/calendar-period';
import { EmptyPeriodNotice } from '@/features/events/components/empty-period-notice';
import { EventDialog } from '@/features/events/components/event-dialog';
import { EventFilters } from '@/features/events/components/event-filters';
import { type EventFormTarget, nextFullHour } from '@/features/events/components/event-form-dialog';
import { CALENDAR_HEIGHT, CalendarGridSkeleton } from '@/features/events/components/event-skeletons';
import { ImportanceMark } from '@/features/events/components/importance-mark';
import { SeriesIcon } from '@/features/events/components/series-icon';
import { SharedIcon } from '@/features/events/components/shared-icon';
import type { EventItem } from '@/features/events/queries';
import { calendarSearchParams, eventFilterParsers, toDayParam } from '@/features/events/search-params';
import { useIsBrowser } from '@/lib/use-is-browser';

type EventCalendarProps = {
  events: EventItem[];
  /** The view and the first day (`yyyy-MM-dd`) of the period the server loaded events for. */
  view: CalendarView;
  firstDay: string;
  /** Whether the event form offers reminder emails. */
  canRemind: boolean;
};

const FULLCALENDAR_VIEWS = {
  month: 'dayGridMonth',
  week: 'timeGridWeek',
  day: 'timeGridDay',
} satisfies Record<CalendarView, string>;

const VIEW_LABELS: Record<CalendarView, string> = { month: 'Month', week: 'Week', day: 'Day' };

function toCalendarView(fullCalendarView: string): CalendarView {
  return CALENDAR_VIEWS.find((view) => FULLCALENDAR_VIEWS[view] === fullCalendarView) ?? 'month';
}

type PeriodTitle = {
  /** The bold part of the heading: "December", "6–12 December", "Friday 4 December". */
  name: string;
  year: string;
  /** The period inside a sentence: "in December", "in the week of 6 December", "on 4 December". */
  inSentence: string;
};

/** `end` is exclusive, as FullCalendar reports it. */
function periodTitle(view: CalendarView, start: Date, end: Date): PeriodTitle {
  const last = subDays(end, 1);
  const year = format(last, 'yyyy');
  switch (view) {
    case 'month':
      return { name: format(start, 'MMMM'), year, inSentence: `in ${format(start, 'MMMM')}` };
    case 'week': {
      // "6–12 December", but "29 November – 5 December": a bare dash would bind "November–5".
      const name = isSameMonth(start, last)
        ? `${format(start, 'd')}–${format(last, 'd MMMM')}`
        : `${format(start, isSameYear(start, last) ? 'd MMMM' : 'd MMMM yyyy')} – ${format(last, 'd MMMM')}`;
      return {
        name,
        year,
        inSentence: `in the week of ${format(start, 'd MMMM')}`,
      };
    }
    case 'day':
      return { name: format(start, 'EEEE d MMMM'), year, inSentence: `on ${format(start, 'd MMMM')}` };
  }
}

const DEFAULT_START_HOUR = 9;
const DAY_CELL_CLASS = 'calendar-day';
const EVENT_CLASS = 'calendar-event';
const TIME_GRID_EVENT_CLASS = 'calendar-timed-event';
const UNREACHABLE_MESSAGE = "Couldn't save the move. Check your connection and try again.";
const TIME_FORMAT = { hour: '2-digit', minute: '2-digit', hour12: false } as const;

export function EventCalendar({ events, view, firstDay, canRemind }: EventCalendarProps) {
  const controller = useCalendarController();
  // A phone-width day cell fits about eight characters; the title matters more than the time.
  const isCompact = useMediaQuery(useTheme().breakpoints.down('sm'));
  const [dialog, setDialog] = useState<EventFormTarget | null>(null);
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);
  const [isLoading, startLoading] = useTransition();
  // Replace, not push: the back button would change the URL but not the calendar.
  const [, setPeriod] = useQueryStates(
    { view: calendarSearchParams.view, date: calendarSearchParams.date },
    { shallow: false, history: 'replace', startTransition: startLoading },
  );
  const isBrowser = useIsBrowser();
  const [{ q, importance }, setFilters] = useQueryStates(eventFilterParsers, {
    shallow: false,
    history: 'replace',
    startTransition: startLoading,
  });

  // FullCalendar has already moved the event; the server either keeps it there or it goes back.
  const reschedule = ({ event: moved, revert }: EventDropInfo | EventResizeDoneInfo) => {
    const { id, start, end, allDay } = moved;
    if (!start) return revert();
    startLoading(async () => {
      const response = await rescheduleEvent({
        id,
        startsAt: start,
        // A timed event dropped on a day becomes that whole day.
        endsAt: end ?? (allDay ? addDays(startOfDay(start), 1) : null),
        isAllDay: allDay,
      }).catch(() => null);
      // A failed request rejects; left alone it would reach the error page and hide the calendar.
      const message =
        response === null ? UNREACHABLE_MESSAGE : 'error' in response ? response.error.message : null;
      if (message) {
        revert();
        setRescheduleError(message);
      }
    });
  };

  const eventsById = useMemo(() => new Map(events.map((event) => [event.id, event])), [events]);
  const calendarEvents = useMemo(
    () =>
      events.map((event): EventInput => ({
        id: event.id,
        title: event.title,
        start: event.startsAt,
        end: event.endsAt ?? undefined,
        allDay: event.isAllDay,
        // Only the owner moves an event; the server would refuse a recipient's drag anyway.
        editable: !event.sharedBy,
      })),
    [events],
  );
  const shown = controller.view;
  const shownView = shown ? toCalendarView(shown.type) : view;
  const title = shown && periodTitle(shownView, shown.currentStart, shown.currentEnd);
  // Judged only once the server has answered for the period on screen, or it would flash while paging.
  const isPeriodEmpty =
    !isLoading &&
    shown !== undefined &&
    shownView === view &&
    toDayParam(shown.currentStart) === firstDay &&
    !events.some(
      (event) =>
        event.startsAt < shown.currentEnd &&
        (event.endsAt ? event.endsAt > shown.currentStart : event.startsAt >= shown.currentStart),
    );

  return (
    <Stack spacing={2}>
      <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
        <Typography variant="h5" component="h1" sx={{ flexGrow: 1, minWidth: 'max-content' }}>
          {title ? (
            <>
              {title.name}{' '}
              <Box component="span" sx={{ fontWeight: 300, color: 'text.secondary' }}>
                {title.year}
              </Box>
            </>
          ) : (
            // Holds the line height until the calendar reports its period.
            ' '
          )}
        </Typography>
        <Stack direction="row" sx={{ alignItems: 'center', gap: 0.5 }}>
          <IconButton aria-label={`Previous ${shownView}`} onClick={() => controller.prev()}>
            <ChevronLeftIcon />
          </IconButton>
          <Button color="inherit" variant="outlined" onClick={() => controller.today()}>
            Today
          </Button>
          <IconButton aria-label={`Next ${shownView}`} onClick={() => controller.next()}>
            <ChevronRightIcon />
          </IconButton>
        </Stack>
        <ToggleButtonGroup
          exclusive
          size="small"
          aria-label="Calendar view"
          value={shownView}
          // Clicking the selected view again would clear it; one is always shown.
          onChange={(_, value: CalendarView | null) => {
            if (value) controller.changeView(FULLCALENDAR_VIEWS[value]);
          }}
        >
          {CALENDAR_VIEWS.map((value) => (
            <ToggleButton key={value} value={value} sx={{ px: 1.5 }}>
              {VIEW_LABELS[value]}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => setDialog({ startsAt: nextFullHour() })}
        >
          New event
        </Button>
      </Stack>

      <EventFilters startTransition={startLoading} />

      {isPeriodEmpty && title && (
        <EmptyPeriodNotice
          period={title.inSentence}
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
          // In a time grid the block's height is the event's length, so it needs a shape to show it.
          [`& .${TIME_GRID_EVENT_CLASS}`]: {
            backgroundColor: theme.alpha(theme.palette.primary.main, 0.1),
            borderColor: 'transparent',
            borderLeft: `3px solid ${theme.palette.primary.main}`,
          },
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
            plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin, breezyThemePlugin]}
            initialView={FULLCALENDAR_VIEWS[view]}
            initialDate={firstDay}
            headerToolbar={false}
            nowIndicator
            scrollTime="08:00:00"
            slotHeaderFormat={TIME_FORMAT}
            views={{
              timeGrid: { eventClass: TIME_GRID_EVENT_CLASS },
              timeGridWeek: { dayHeaderFormat: { weekday: 'short', day: 'numeric' } },
              // The heading already names the day.
              timeGridDay: { dayHeaders: false },
            }}
            borderless
            height={CALENDAR_HEIGHT}
            fixedWeekCount={false}
            dayCellClass={DAY_CELL_CLASS}
            eventClass={EVENT_CLASS}
            dayMaxEvents
            // Block, not the theme's dot style for timed events: the content spans the cell's width.
            eventDisplay="block"
            displayEventTime={!isCompact}
            eventTimeFormat={TIME_FORMAT}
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
                {eventsById.get(shown.id)?.series && <SeriesIcon />}
                <SharedIcon ownerName={eventsById.get(shown.id)?.sharedBy ?? null} />
              </Box>
            )}
            datesSet={({ view: visible }) => {
              const visibleView = toCalendarView(visible.type);
              const visibleDay = toDayParam(visible.currentStart);
              if (visibleView !== view || visibleDay !== firstDay) {
                void setPeriod({ view: visibleView, date: visibleDay });
              }
            }}
            // A day cell has no time, so it starts at a default hour; a time slot has its own.
            // Drag to move, drag an edge to resize. The dialog stays the keyboard way to do both.
            editable
            eventDrop={reschedule}
            eventResize={reschedule}
            dateClick={({ date, allDay }) =>
              setDialog({ startsAt: allDay ? setHours(date, DEFAULT_START_HOUR) : date })
            }
            eventClick={({ event: clicked }) => {
              const event = eventsById.get(clicked.id);
              if (event) setDialog({ event });
            }}
          />
        ) : (
          <CalendarGridSkeleton />
        )}
      </Paper>

      {dialog && <EventDialog {...dialog} canRemind={canRemind} onClose={() => setDialog(null)} />}

      <Snackbar
        open={rescheduleError !== null}
        autoHideDuration={6000}
        onClose={() => setRescheduleError(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert severity="error" variant="filled" onClose={() => setRescheduleError(null)}>
          {rescheduleError}
        </Alert>
      </Snackbar>
    </Stack>
  );
}
