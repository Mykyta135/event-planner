import EventNoteIcon from '@mui/icons-material/EventNote';
import AppBar from '@mui/material/AppBar';
import Box from '@mui/material/Box';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import { redirect } from 'next/navigation';
import { UserMenu } from '@/features/auth/components/user-menu';
import { VerifyEmailBanner } from '@/features/auth/components/verify-email-banner';
import { findUnverifiedEmail } from '@/features/auth/email-verification';
import { EventViewTabs } from '@/features/events/components/event-view-tabs';
import { auth } from '@/server/auth';
import { isEmailEnabled } from '@/server/email';

export default async function AppLayout({ children }: LayoutProps<'/'>) {
  // The proxy already redirects guests; this covers a session that expired after it ran.
  const session = await auth();
  if (!session) redirect('/login');

  const { name, email, image } = session.user;
  // From the database, not the JWT: the session was issued before the link was opened.
  const unverifiedEmail = isEmailEnabled ? await findUnverifiedEmail(session.user.id) : null;

  return (
    <Box sx={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
      <AppBar position="sticky">
        <Toolbar sx={{ gap: { xs: 1, sm: 2 } }}>
          <EventNoteIcon color="primary" />
          {/* A phone-width bar holds the logo, both tabs and the avatar, but not the name too. */}
          <Typography variant="h6" component="p" sx={{ display: { xs: 'none', sm: 'block' } }}>
            Event Planner
          </Typography>
          <EventViewTabs />
          <Box sx={{ flexGrow: 1 }} />
          <UserMenu user={{ name: name ?? email ?? 'Account', email: email ?? '', image: image ?? null }} />
        </Toolbar>
      </AppBar>
      {unverifiedEmail && <VerifyEmailBanner email={unverifiedEmail} />}
      <Box component="main" sx={{ flexGrow: 1 }}>
        {children}
      </Box>
    </Box>
  );
}
