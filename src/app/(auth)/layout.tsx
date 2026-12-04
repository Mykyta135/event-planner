import EventNoteIcon from '@mui/icons-material/EventNote';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { redirect } from 'next/navigation';
import { Marker } from '@/components/marker';
import { auth } from '@/server/auth';

const HIGHLIGHTS = [
  'See your month at a glance',
  'Mark what matters: normal, important, critical',
  'Find any event by keyword',
];

export default async function AuthLayout({ children }: LayoutProps<'/'>) {
  if (await auth()) redirect('/calendar');

  return (
    <Box sx={{ minHeight: '100dvh', display: 'grid', gridTemplateColumns: { md: '1fr 1fr' } }}>
      <Stack
        sx={{
          display: { xs: 'none', md: 'flex' },
          justifyContent: 'center',
          gap: 4,
          px: 8,
          bgcolor: 'background.paper',
          borderRight: 1,
          borderColor: 'divider',
        }}
      >
        <EventNoteIcon sx={{ fontSize: 48 }} />
        <Typography variant="h3" component="p" sx={{ maxWidth: '12em', textWrap: 'balance' }}>
          Plan your events, keep <Marker color="important">what matters</Marker> in view.
        </Typography>
        <Stack component="ul" spacing={1.5} sx={{ m: 0, pl: 2.5, color: 'text.secondary' }}>
          {HIGHLIGHTS.map((highlight) => (
            <Typography component="li" key={highlight}>
              {highlight}
            </Typography>
          ))}
        </Stack>
      </Stack>

      <Stack sx={{ alignItems: 'center', justifyContent: 'center', p: { xs: 2, sm: 4 } }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 3, color: 'primary.main' }}>
          <EventNoteIcon />
          <Typography variant="h6" component="p">
            Event Planner
          </Typography>
        </Stack>
        <Paper variant="outlined" sx={{ width: '100%', maxWidth: 420, p: { xs: 3, sm: 4 } }}>
          {children}
        </Paper>
      </Stack>
    </Box>
  );
}
