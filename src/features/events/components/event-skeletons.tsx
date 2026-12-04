import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';

export const CALENDAR_HEIGHT = 680;

/** The title row and the filters row that both views start with. */
export function EventViewHeaderSkeleton() {
  return (
    <>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
        <Skeleton variant="text" width={180} sx={{ fontSize: '2.125rem' }} />
        <Skeleton variant="rounded" width={130} height={37} />
      </Stack>
      <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ gap: 1.5 }}>
        <Skeleton variant="rounded" height={40} sx={{ width: { sm: 360 } }} />
        <Skeleton variant="rounded" height={40} sx={{ width: { sm: 236 } }} />
      </Stack>
    </>
  );
}

export function CalendarGridSkeleton() {
  return (
    <Box sx={{ p: 2 }}>
      <Skeleton variant="rounded" height={CALENDAR_HEIGHT - 32} />
    </Box>
  );
}

export function EventDaysSkeleton() {
  return (
    <Stack spacing={3}>
      {[0, 1, 2].map((day) => (
        <Box key={day}>
          <Skeleton variant="text" width={160} sx={{ mb: 1 }} />
          <Paper variant="outlined" sx={{ px: 2, py: 1.5 }}>
            <Stack direction="row" sx={{ alignItems: 'center', gap: 2 }}>
              <Skeleton variant="text" width={52} />
              <Box sx={{ flexGrow: 1 }}>
                <Skeleton variant="text" width="45%" />
                <Skeleton variant="text" width="70%" />
              </Box>
            </Stack>
          </Paper>
        </Box>
      ))}
    </Stack>
  );
}
