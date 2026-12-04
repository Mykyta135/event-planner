import Container from '@mui/material/Container';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Privacy policy' };

const SECTIONS = [
  {
    title: 'What is stored',
    text: 'Your name and email address, a hash of your password if you set one, the address of your profile picture if you sign in with Google, and the events you create. Failed sign-ins and registrations are counted for a day under a one-way hash of the email and IP address, to slow down password guessing.',
  },
  {
    title: 'How it is used',
    text: 'Only to sign you in and show you your events. Nothing is sold or shared for advertising, and there is no analytics or tracking. A session cookie keeps you signed in.',
  },
  {
    title: 'Where it is kept',
    text: 'The app is hosted on Vercel and the database on Neon, in Frankfurt.',
  },
];

export default function PrivacyPage() {
  return (
    <Container component="main" maxWidth="sm" sx={{ py: 6 }}>
      <Stack spacing={3}>
        <Typography variant="h4" component="h1">
          Privacy policy
        </Typography>
        {SECTIONS.map(({ title, text }) => (
          <div key={title}>
            <Typography variant="h6" component="h2" gutterBottom>
              {title}
            </Typography>
            <Typography color="text.secondary">{text}</Typography>
          </div>
        ))}
        <div>
          <Typography variant="h6" component="h2" gutterBottom>
            Deleting your data
          </Typography>
          <Typography color="text.secondary">
            Choose &ldquo;Delete account&rdquo; in the account menu. Your account and all your events are
            removed from the database at once, and you are signed out.
          </Typography>
        </div>
        <Typography variant="body2">
          <Link href="/">Back to Event Planner</Link>
        </Typography>
      </Stack>
    </Container>
  );
}
