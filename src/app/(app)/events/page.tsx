import Container from '@mui/material/Container';
import type { Metadata } from 'next';
import { EventList } from '@/features/events/components/event-list';
import { listEventsPage } from '@/features/events/queries';
import { canSendReminders } from '@/features/events/reminder-emails';
import { loadListSearchParams } from '@/features/events/search-params';

export const metadata: Metadata = { title: 'Events' };

export default async function EventsPage({ searchParams }: PageProps<'/events'>) {
  const request = await loadListSearchParams(searchParams);
  const eventsPage = await listEventsPage(request);

  return (
    <Container maxWidth="md" sx={{ py: { xs: 2, md: 4 } }}>
      <EventList {...eventsPage} period={request.period} canRemind={canSendReminders} />
    </Container>
  );
}
