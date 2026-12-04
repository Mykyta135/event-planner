import Divider from '@mui/material/Divider';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { Metadata } from 'next';
import { GoogleSignInButton } from '@/features/auth/components/google-sign-in-button';
import { RegisterForm } from '@/features/auth/components/register-form';
import { isGoogleEnabled } from '@/server/auth';

export const metadata: Metadata = { title: 'Create account' };

export default async function RegisterPage({ searchParams }: PageProps<'/register'>) {
  const { next } = await searchParams;
  const callbackPath = typeof next === 'string' ? next : undefined;
  const loginHref = callbackPath ? `/login?${new URLSearchParams({ next: callbackPath })}` : '/login';

  return (
    <Stack spacing={3}>
      <div>
        <Typography variant="h5" component="h1" gutterBottom>
          Create your account
        </Typography>
        <Typography color="text.secondary">Start planning in under a minute.</Typography>
      </div>

      {isGoogleEnabled && (
        <>
          <GoogleSignInButton callbackPath={callbackPath} />
          <Divider>or</Divider>
        </>
      )}

      <RegisterForm callbackPath={callbackPath} />

      <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center' }}>
        Already have an account? <Link href={loginHref}>Sign in</Link>
      </Typography>
    </Stack>
  );
}
