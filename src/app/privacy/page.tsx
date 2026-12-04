import Container from '@mui/material/Container';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Privacy policy' };

const SECTIONS = [
  {
    title: 'What is stored',
    text: 'Your name and email address, a hash of your password if you set one, whether and when you verified your email, the address of your profile picture if you sign in with Google, and the events you create with their repeat rules and reminder choices. Links we email you are stored only as a one-way hash until they are used or expire. Sign-ins, registrations, password-reset requests, verification emails and shares are counted for a day under a one-way hash of the email, IP address or account, to slow down abuse.',
  },
  {
    title: 'Sharing',
    text: 'When you share an event, the email address you enter is stored with that event, whether or not it belongs to an account, so that its owner can see the event once they verify that address. No email is sent to them. They see your name, the event and its times. You can revoke a share at any time; deleting the event deletes its shares. If someone shares an event with your address, that address stays on their event until they revoke it or you remove the event from your calendar.',
  },
  {
    title: 'How it is used',
    text: 'To sign you in, show you your events and the events shared with you, and send the emails you ask for: password reset links, email verification links and event reminders. Nothing is sold or shared for advertising, and there is no analytics or tracking. A session cookie keeps you signed in.',
  },
  {
    title: 'Where it is kept',
    text: 'The app is hosted on Vercel and the database on Neon, in Frankfurt. Emails are sent through Resend, which receives your address and the text of the email.',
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
            Choose &ldquo;Delete account&rdquo; in the account menu. Your account, your events with their
            series and shares, and your pending email links are removed from the database at once, and you are
            signed out on every device. Shares other people made to your address belong to their events and
            stay until they revoke them.
          </Typography>
        </div>
        <Typography variant="body2">
          <Link href="/">Back to Event Planner</Link>
        </Typography>
      </Stack>
    </Container>
  );
}
