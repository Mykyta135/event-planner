import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ForgotPasswordForm } from '@/features/auth/components/forgot-password-form';
import { isEmailEnabled } from '@/server/email';

export const metadata: Metadata = { title: 'Forgot password' };

export default function ForgotPasswordPage() {
  if (!isEmailEnabled) notFound();

  return (
    <Stack spacing={3}>
      <div>
        <Typography variant="h5" component="h1" gutterBottom>
          Forgot your password?
        </Typography>
        <Typography color="text.secondary">
          Enter your email and we’ll send you a link to choose a new one.
        </Typography>
      </div>

      <ForgotPasswordForm />

      <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center' }}>
        Remembered it? <Link href="/login">Sign in</Link>
      </Typography>
    </Stack>
  );
}
