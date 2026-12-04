import Alert from '@mui/material/Alert';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ResetPasswordForm } from '@/features/auth/components/reset-password-form';
import { isEmailEnabled } from '@/server/email';

export const metadata: Metadata = { title: 'Choose a new password' };

export default async function ResetPasswordPage({ searchParams }: PageProps<'/reset-password'>) {
  if (!isEmailEnabled) notFound();
  const { token } = await searchParams;

  return (
    <Stack spacing={3}>
      <div>
        <Typography variant="h5" component="h1" gutterBottom>
          Choose a new password
        </Typography>
        <Typography color="text.secondary">You’ll sign in with it from now on.</Typography>
      </div>

      {/* The token is checked only on submit: opening the link must not use it up. */}
      {typeof token === 'string' ? (
        <ResetPasswordForm token={token} />
      ) : (
        <Alert severity="error">
          This link is incomplete. <Link href="/forgot-password">Ask for a new one</Link>.
        </Alert>
      )}

      <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center' }}>
        <Link href="/login">Back to sign in</Link>
      </Typography>
    </Stack>
  );
}
