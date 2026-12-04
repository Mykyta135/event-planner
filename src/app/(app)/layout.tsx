import EventNoteIcon from '@mui/icons-material/EventNote';
import AppBar from '@mui/material/AppBar';
import Box from '@mui/material/Box';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import { redirect } from 'next/navigation';
import { UserMenu } from '@/features/auth/components/user-menu';
import { auth } from '@/server/auth';

export default async function AppLayout({ children }: LayoutProps<'/'>) {
  // The proxy already redirects guests; this covers a session that expired after it ran.
  const session = await auth();
  if (!session) redirect('/login');

  const { name, email, image } = session.user;

  return (
    <Box sx={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
      <AppBar position="sticky">
        <Toolbar sx={{ gap: 1 }}>
          <EventNoteIcon color="primary" />
          <Typography variant="h6" component="p" sx={{ flexGrow: 1 }}>
            Event Planner
          </Typography>
          <UserMenu user={{ name: name ?? email ?? 'Account', email: email ?? '', image: image ?? null }} />
        </Toolbar>
      </AppBar>
      <Box component="main" sx={{ flexGrow: 1 }}>
        {children}
      </Box>
    </Box>
  );
}
