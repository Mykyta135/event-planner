'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { FormTextField } from '@/components/form-text-field';
import { resetPassword } from '@/features/auth/password-reset-actions';
import { resetPasswordSchema } from '@/features/auth/schemas';

export function ResetPasswordForm({ token }: { token: string }) {
  const [isChanged, setIsChanged] = useState(false);
  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    const response = await resetPassword({ ...values, token });
    if ('error' in response) setError('root.server', { message: response.error.message });
    else setIsChanged(true);
  });

  if (isChanged) {
    return (
      <Stack spacing={2}>
        <Alert severity="success">
          Your password is changed, and every device that was signed in is signed out.
        </Alert>
        <Button variant="contained" size="large" href="/login">
          Sign in
        </Button>
      </Stack>
    );
  }

  return (
    <Stack component="form" noValidate onSubmit={onSubmit} spacing={2}>
      {errors.root?.server && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" href="/forgot-password">
              New link
            </Button>
          }
        >
          {errors.root.server.message}
        </Alert>
      )}
      <FormTextField
        control={control}
        name="password"
        label="New password"
        type="password"
        autoComplete="new-password"
        helperText="At least 8 characters"
        autoFocus
        fullWidth
      />
      <Button type="submit" variant="contained" size="large" loading={isSubmitting}>
        Set new password
      </Button>
    </Stack>
  );
}
