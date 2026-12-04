import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import { useForm, useWatch } from 'react-hook-form';
import { FormTextField } from '@/components/form-text-field';
import { deleteAccount } from '@/features/auth/actions';
import { deleteAccountSchema } from '@/features/auth/schemas';

type DeleteAccountDialogProps = {
  email: string;
  onCancel: () => void;
};

export function DeleteAccountDialog({ email, onCancel }: DeleteAccountDialogProps) {
  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(deleteAccountSchema),
    defaultValues: { email: '' },
  });
  const typedEmail = useWatch({ control, name: 'email' });
  const isConfirmed = typedEmail.trim().toLowerCase() === email.toLowerCase();

  // On success the action signs out and redirects, so only the error branch needs handling here.
  const onSubmit = handleSubmit(async (values) => {
    const response = await deleteAccount(values);
    if ('error' in response) setError('root.server', { message: response.error.message });
  });

  return (
    <Dialog open onClose={onCancel} maxWidth="xs" fullWidth>
      <Box component="form" noValidate onSubmit={onSubmit} sx={{ display: 'contents' }}>
        <DialogTitle>Delete account?</DialogTitle>
        <DialogContent>
          {errors.root?.server && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {errors.root.server.message}
            </Alert>
          )}
          <DialogContentText sx={{ mb: 2 }}>
            Your account and all your events will be removed for good. Type <strong>{email}</strong> to
            confirm.
          </DialogContentText>
          <FormTextField
            control={control}
            name="email"
            label="Your email"
            type="email"
            autoComplete="off"
            autoFocus
            fullWidth
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={onCancel} color="inherit">
            Cancel
          </Button>
          <Button
            type="submit"
            color="error"
            variant="contained"
            disabled={!isConfirmed}
            loading={isSubmitting}
          >
            Delete account
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
