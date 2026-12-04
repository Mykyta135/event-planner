import LinkOffIcon from '@mui/icons-material/LinkOff';
import MarkEmailReadIcon from '@mui/icons-material/MarkEmailReadOutlined';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import type { Metadata } from 'next';
import { MessageCard } from '@/components/message-card';
import { verifyEmail } from '@/features/auth/email-verification';

export const metadata: Metadata = { title: 'Verify email' };

// Outside the (auth) and (app) groups: the link works whether or not this browser is signed in.
export default async function VerifyEmailPage({ searchParams }: PageProps<'/verify-email'>) {
  const { token } = await searchParams;
  const isVerified = typeof token === 'string' && (await verifyEmail(token));
  const goToCalendar = (
    <Button variant="contained" href="/calendar">
      Go to the calendar
    </Button>
  );

  return (
    <Container component="main" maxWidth="sm" sx={{ py: { xs: 4, md: 8 } }}>
      {isVerified ? (
        <MessageCard
          icon={MarkEmailReadIcon}
          title="Email verified"
          hint="Thanks for confirming your address."
          action={goToCalendar}
        />
      ) : (
        <MessageCard
          icon={LinkOffIcon}
          title="Link expired or already used"
          hint="Sign in and choose “Resend link” in the banner at the top to get a new one."
          action={goToCalendar}
        />
      )}
    </Container>
  );
}
