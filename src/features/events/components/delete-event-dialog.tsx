import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import { useState, useTransition } from 'react';
import { deleteEvent, deleteEventSeries } from '@/features/events/actions';
import { type SeriesScope, SeriesScopeDialog } from '@/features/events/components/series-scope-dialog';
import type { EventItem } from '@/features/events/queries';

type DeleteEventDialogProps = {
  event: Pick<EventItem, 'id' | 'title' | 'series'>;
  onCancel: () => void;
  onDeleted: () => void;
};

/** Confirms the delete; for an event in a series, also asks whether it is that event or all of them. */
export function DeleteEventDialog({ event, onCancel, onDeleted }: DeleteEventDialogProps) {
  const [isDeleting, startDeleting] = useTransition();
  const [scope, setScope] = useState<SeriesScope | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const confirm = (chosen: SeriesScope) =>
    startDeleting(async () => {
      setScope(chosen);
      const deleteAction = chosen === 'series' ? deleteEventSeries : deleteEvent;
      const response = await deleteAction({ id: event.id });
      if ('error' in response) setErrorMessage(response.error.message);
      else onDeleted();
    });

  if (event.series) {
    return (
      <SeriesScopeDialog
        title="Delete repeating event?"
        eventLabel="This event"
        seriesLabel="All events"
        errorMessage={errorMessage}
        pending={isDeleting ? scope : null}
        isDestructive
        onChoose={confirm}
        onCancel={onCancel}
      >
        &ldquo;{event.title}&rdquo; repeats. Remove only this event, or every event in the series?
      </SeriesScopeDialog>
    );
  }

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
        <Button onClick={() => confirm('event')} color="error" variant="contained" loading={isDeleting}>
          Delete
        </Button>
      </DialogActions>
    </Dialog>
  );
}
