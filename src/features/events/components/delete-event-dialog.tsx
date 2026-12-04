import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import { useState, useTransition } from 'react';
import { deleteEvent } from '@/features/events/actions';

type DeleteEventDialogProps = {
  event: { id: string; title: string };
  onCancel: () => void;
  onDeleted: () => void;
};

export function DeleteEventDialog({ event, onCancel, onDeleted }: DeleteEventDialogProps) {
  const [isDeleting, startDeleting] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const confirm = () =>
    startDeleting(async () => {
      const response = await deleteEvent({ id: event.id });
      if ('error' in response) setErrorMessage(response.error.message);
      else onDeleted();
    });

  return (
    <Dialog open onClose={onCancel} maxWidth="xs" fullWidth>
      <DialogTitle>Delete event?</DialogTitle>
      <DialogContent>
        {errorMessage && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {errorMessage}
          </Alert>
        )}
        <DialogContentText>&ldquo;{event.title}&rdquo; will be removed for good.</DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel} color="inherit">
          Cancel
        </Button>
        <Button onClick={confirm} color="error" variant="contained" loading={isDeleting}>
          Delete
        </Button>
      </DialogActions>
    </Dialog>
  );
}
