'use client';

import '@fullcalendar/react/skeleton.css';
import '@fullcalendar/react/themes/breezy/theme.css';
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
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import { useTheme } from '@mui/material/styles';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { setHours } from 'date-fns';
import { useQueryState } from 'nuqs';
import { useMemo, useState, useTransition } from 'react';
import { EventFilters } from '@/features/events/components/event-filters';
import {
  EventFormDialog,
  type EventFormTarget,
  nextFullHour,
} from '@/features/events/components/event-form-dialog';
import { IMPORTANCE_DISPLAY } from '@/features/events/importance';
import type { EventItem } from '@/features/events/queries';
import { parseAsMonth, toMonthParam } from '@/features/events/search-params';
import { useIsBrowser } from '@/lib/use-is-browser';

type EventCalendarProps = {
  events: EventItem[];
  /** `yyyy-MM`, the month the server loaded events for. */
  month: string;
};

const DEFAULT_START_HOUR = 9;
const CALENDAR_HEIGHT = 680;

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

  const calendarEvents = useMemo(
    () =>
      events.map((event): EventInput => ({
        id: event.id,
        title: event.title,
        start: event.startsAt,
        color: `var(--mui-palette-${IMPORTANCE_DISPLAY[event.importance].color}-main)`,
      })),
    [events],
  );

  return (
    <Stack spacing={2}>
      <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
        <Typography variant="h5" component="h1" sx={{ flexGrow: 1, minWidth: 'max-content' }}>
          {controller.view?.title ?? ' '}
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

      <Paper variant="outlined" sx={{ position: 'relative', overflow: 'hidden' }}>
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
            dayMaxEvents
            // Filled blocks: the theme's default dot style for timed events hides the importance colour.
            eventDisplay="block"
            displayEventTime={!isCompact}
            eventTimeFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
            events={calendarEvents}
            datesSet={({ view }) => {
              const visibleMonth = toMonthParam(view.currentStart);
              if (visibleMonth !== month) void setMonth(visibleMonth);
            }}
            dateClick={({ date }) => setDialog({ startsAt: setHours(date, DEFAULT_START_HOUR) })}
            eventClick={({ event: clicked }) => {
              const event = events.find((candidate) => candidate.id === clicked.id);
              if (event) setDialog({ event });
            }}
          />
        ) : (
          <Box sx={{ p: 2 }}>
            <Skeleton variant="rounded" height={CALENDAR_HEIGHT - 32} />
          </Box>
        )}
      </Paper>

      {dialog && <EventFormDialog {...dialog} onClose={() => setDialog(null)} />}
    </Stack>
  );
}
