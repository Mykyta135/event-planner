'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import { useForm } from 'react-hook-form';
import { FormTextField } from '@/components/form-text-field';
import { register } from '@/features/auth/actions';
import { registerSchema } from '@/features/auth/schemas';

export function RegisterForm({ callbackPath }: { callbackPath: string | undefined }) {
  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    const response = await register({ ...values, callbackPath });
    if ('error' in response) setError('root.server', { message: response.error.message });
  });

  return (
    <Stack component="form" noValidate onSubmit={onSubmit} spacing={2}>
      {errors.root?.server && <Alert severity="error">{errors.root.server.message}</Alert>}
      <FormTextField control={control} name="name" label="Name" autoComplete="name" autoFocus fullWidth />
      <FormTextField
        control={control}
        name="email"
        label="Email"
        type="email"
        autoComplete="email"
        fullWidth
      />
      <FormTextField
        control={control}
        name="password"
        label="Password"
        type="password"
        autoComplete="new-password"
        helperText="At least 8 characters"
        fullWidth
      />
      <Button type="submit" variant="contained" size="large" loading={isSubmitting}>
        Create account
      </Button>
    </Stack>
  );
}
