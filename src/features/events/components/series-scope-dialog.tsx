import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import type { ReactNode } from 'react';

export type SeriesScope = 'event' | 'series';

type SeriesScopeDialogProps = {
  title: string;
  children: ReactNode;
  /** Labels of the two choices, such as "Delete this event" and "Delete all". */
  eventLabel: string;
  seriesLabel: string;
  /** Why only the whole series can be chosen, when it can't be just this event. */
  eventDisabledReason?: string;
  errorMessage: string | null;
  /** The choice being saved, which shows a spinner on its button. */
  pending: SeriesScope | null;
  isDestructive?: boolean;
  onChoose: (scope: SeriesScope) => void;
  onCancel: () => void;
};

/** Asks whether a change to an event in a series is for that event alone or for all of them. */
export function SeriesScopeDialog({
  title,
  children,
  eventLabel,
  seriesLabel,
  eventDisabledReason,
  errorMessage,
  pending,
  isDestructive = false,
  onChoose,
  onCancel,
}: SeriesScopeDialogProps) {
  const color = isDestructive ? 'error' : 'primary';
  return (
    <Dialog open onClose={onCancel} maxWidth="xs" fullWidth>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        {errorMessage && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {errorMessage}
          </Alert>
        )}
        <DialogContentText>{children}</DialogContentText>
        {eventDisabledReason && (
          <DialogContentText variant="body2" sx={{ mt: 1.5 }}>
            {eventDisabledReason}
          </DialogContentText>
        )}
      </DialogContent>
      <DialogActions disableSpacing sx={{ flexWrap: 'wrap', gap: 1 }}>
        <Button onClick={onCancel} color="inherit" sx={{ mr: 'auto' }}>
          Cancel
        </Button>
        <Button
          onClick={() => onChoose('event')}
          color={color}
          variant="outlined"
          disabled={eventDisabledReason !== undefined || pending === 'series'}
          loading={pending === 'event'}
        >
          {eventLabel}
        </Button>
        <Button
          onClick={() => onChoose('series')}
          color={color}
          variant="contained"
          disabled={pending === 'event'}
          loading={pending === 'series'}
        >
          {seriesLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
