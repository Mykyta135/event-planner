import Container from '@mui/material/Container';
import Stack from '@mui/material/Stack';
import { EventDaysSkeleton, EventViewHeaderSkeleton } from '@/features/events/components/event-skeletons';

export default function EventsLoading() {
  return (
    <Container maxWidth="md" sx={{ py: { xs: 2, md: 4 } }}>
      <Stack spacing={2} aria-busy aria-label="Loading events">
        <EventViewHeaderSkeleton />
        <EventDaysSkeleton />
      </Stack>
    </Container>
  );
}
