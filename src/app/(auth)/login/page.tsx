import Alert from '@mui/material/Alert';
import Divider from '@mui/material/Divider';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { Metadata } from 'next';
import { GoogleSignInButton } from '@/features/auth/components/google-sign-in-button';
import { LoginForm } from '@/features/auth/components/login-form';
import { isGoogleEnabled, PASSWORD_ACCOUNT_ERROR } from '@/server/auth';
import { isEmailEnabled } from '@/server/email';

export const metadata: Metadata = { title: 'Sign in' };

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  const { next, error } = await searchParams;
  const callbackPath = typeof next === 'string' ? next : undefined;
  const registerHref = callbackPath
    ? `/register?${new URLSearchParams({ next: callbackPath })}`
    : '/register';

  return (
    <Stack spacing={3}>
      <div>
        <Typography variant="h5" component="h1" gutterBottom>
          Welcome back
        </Typography>
        <Typography color="text.secondary">Sign in to see your events.</Typography>
      </div>

      {/* Auth.js sends failed OAuth sign-ins (e.g. an unverified Google email) here with ?error. */}
      {error && (
        <Alert severity="error">
          {error === PASSWORD_ACCOUNT_ERROR
            ? 'This email has an account with a password that isn’t verified yet. Sign in with your password below; once you verify your email, Google works too.'
            : 'Google sign-in didn’t go through. Try again.'}
        </Alert>
      )}

      {isGoogleEnabled && (
        <>
          <GoogleSignInButton callbackPath={callbackPath} />
          <Divider>or</Divider>
        </>
      )}

      <LoginForm callbackPath={callbackPath} />

      {isEmailEnabled && (
        <Link href="/forgot-password" variant="body2" sx={{ alignSelf: 'center' }}>
          Forgot your password?
        </Link>
      )}

      <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center' }}>
        No account yet? <Link href={registerHref}>Create one</Link>
      </Typography>
    </Stack>
  );
}
