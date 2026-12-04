'use client';

import GoogleIcon from '@mui/icons-material/Google';
import Button from '@mui/material/Button';
import { useTransition } from 'react';
import { loginWithGoogle } from '@/features/auth/actions';

export function GoogleSignInButton({ callbackPath }: { callbackPath: string | undefined }) {
  // Stays pending while the browser leaves for Google's consent screen.
  const [isPending, startTransition] = useTransition();

  return (
    <Button
      variant="outlined"
      size="large"
      color="inherit"
      fullWidth
      startIcon={<GoogleIcon />}
      loading={isPending}
      onClick={() =>
        startTransition(async () => {
          await loginWithGoogle({ callbackPath });
        })
      }
    >
      Continue with Google
    </Button>
  );
}
