import Container from '@mui/material/Container';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import { CalendarGridSkeleton, EventViewHeaderSkeleton } from '@/features/events/components/event-skeletons';

export default function CalendarLoading() {
  return (
    <Container sx={{ py: { xs: 2, md: 4 } }}>
      <Stack spacing={2} aria-busy aria-label="Loading calendar">
        <EventViewHeaderSkeleton />
        <Paper variant="outlined">
          <CalendarGridSkeleton />
        </Paper>
      </Stack>
    </Container>
  );
}
