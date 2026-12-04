import Container from '@mui/material/Container';
import type { Metadata } from 'next';
import { EventCalendar } from '@/features/events/components/event-calendar';
import { listEventsAroundMonth } from '@/features/events/queries';
import { loadCalendarSearchParams, toMonthParam } from '@/features/events/search-params';

export const metadata: Metadata = { title: 'Calendar' };

export default async function CalendarPage({ searchParams }: PageProps<'/calendar'>) {
  const { month, ...filters } = await loadCalendarSearchParams(searchParams);
  const visibleMonth = month ?? toMonthParam(new Date());
  const events = await listEventsAroundMonth(visibleMonth, filters);

  return (
    <Container sx={{ py: { xs: 2, md: 4 } }}>
      <EventCalendar events={events} month={visibleMonth} />
    </Container>
  );
}
