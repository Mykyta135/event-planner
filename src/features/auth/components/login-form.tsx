'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import { useForm } from 'react-hook-form';
import { FormTextField } from '@/components/form-text-field';
import { login } from '@/features/auth/actions';
import { loginSchema } from '@/features/auth/schemas';

export function LoginForm({ callbackPath }: { callbackPath: string | undefined }) {
  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  // On success the action redirects, so only the error branch needs handling here.
  const onSubmit = handleSubmit(async (values) => {
    const response = await login({ ...values, callbackPath });
    if ('error' in response) setError('root.server', { message: response.error.message });
  });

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
      <FormTextField
        control={control}
        name="password"
        label="Password"
        type="password"
        autoComplete="current-password"
        fullWidth
      />
      <Button type="submit" variant="contained" size="large" loading={isSubmitting}>
        Sign in
      </Button>
    </Stack>
  );
}
