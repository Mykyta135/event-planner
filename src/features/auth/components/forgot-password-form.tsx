'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { FormTextField } from '@/components/form-text-field';
import { requestPasswordReset } from '@/features/auth/password-reset-actions';
import { forgotPasswordSchema } from '@/features/auth/schemas';

export function ForgotPasswordForm() {
  const [isSent, setIsSent] = useState(false);
  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    const response = await requestPasswordReset(values);
    if ('error' in response) setError('root.server', { message: response.error.message });
    else setIsSent(true);
  });

  // The same answer whether or not the account exists, so the form can't be used to look up emails.
  if (isSent) {
    return (
      <Alert severity="success">
        If an account with a password uses this email, we sent it a link to choose a new password. The link
        works for 30 minutes.
      </Alert>
    );
  }

  return (
    <Stack component="form" noValidate onSubmit={onSubmit} spacing={2}>
      {errors.root?.server && <Alert severity="error">{errors.root.server.message}</Alert>}
      <FormTextField
        control={control}
        name="email"
        label="Email"
        type="email"
        autoComplete="email"
        autoFocus
        fullWidth
      />
      <Button type="submit" variant="contained" size="large" loading={isSubmitting}>
        Send reset link
      </Button>
    </Stack>
  );
}
