import Container from '@mui/material/Container';
import type { Metadata } from 'next';
import { calendarPeriod } from '@/features/events/calendar-period';
import { EventCalendar } from '@/features/events/components/event-calendar';
import { listEventsInRange } from '@/features/events/queries';
import { canSendReminders } from '@/features/events/reminder-emails';
import { loadCalendarSearchParams, toDayParam } from '@/features/events/search-params';

export const metadata: Metadata = { title: 'Calendar' };

export default async function CalendarPage({ searchParams }: PageProps<'/calendar'>) {
  const { view, date, ...filters } = await loadCalendarSearchParams(searchParams);
  // The period's first day is what the calendar reports back, so opening it doesn't rewrite the URL.
  const { firstDay } = calendarPeriod(view, date ?? toDayParam(new Date()));
  const events = await listEventsInRange(view, firstDay, filters);

  return (
    <Container sx={{ py: { xs: 2, md: 4 } }}>
      <EventCalendar events={events} view={view} firstDay={firstDay} canRemind={canSendReminders} />
    </Container>
  );
}
