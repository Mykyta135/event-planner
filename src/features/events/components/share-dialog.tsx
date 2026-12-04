import { zodResolver } from '@hookform/resolvers/zod';
import PersonRemoveOutlinedIcon from '@mui/icons-material/PersonRemoveOutlined';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import { useEffect, useState, useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { FormTextField } from '@/components/form-text-field';
import type { SeriesScope } from '@/features/events/components/series-scope-dialog';
import type { EventItem } from '@/features/events/queries';
import { listEventShares, shareEvent, unshareEvent } from '@/features/events/sharing-actions';
import { shareFormSchema } from '@/features/events/sharing-schemas';

type ShareDialogProps = {
  event: Pick<EventItem, 'id' | 'title' | 'series'>;
  onClose: () => void;
};

/** Shares the user's event read-only by email, and lists and revokes who it is shared with. */
export function ShareDialog({ event, onClose }: ShareDialogProps) {
  // Null until the list has loaded.
  const [shares, setShares] = useState<string[] | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  // A share of one event is the narrower choice, so it is the default.
  const [scope, setScope] = useState<SeriesScope>('event');
  const [removing, setRemoving] = useState<string | null>(null);
  const [isRemoving, startRemoving] = useTransition();
  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm({ resolver: zodResolver(shareFormSchema), defaultValues: { email: '' } });

  useEffect(() => {
    let isCurrent = true;
    void listEventShares({ eventId: event.id }).then((response) => {
      if (!isCurrent) return;
      if ('error' in response) setErrorMessage(response.error.message);
      else setShares(response.result.data);
    });
    return () => {
      isCurrent = false;
    };
  }, [event.id]);

  const onSubmit = handleSubmit(async ({ email }) => {
    setErrorMessage(null);
    const response = await shareEvent({ eventId: event.id, email, scope });
    if ('error' in response) return setErrorMessage(response.error.message);
    setShares(response.result.data);
    reset();
  });

  const remove = (email: string) =>
    startRemoving(async () => {
      setRemoving(email);
      setErrorMessage(null);
      const response = await unshareEvent({ eventId: event.id, email, scope });
      if ('error' in response) setErrorMessage(response.error.message);
      else setShares(response.result.data);
    });

  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth>
      <Box component="form" noValidate onSubmit={onSubmit} sx={{ display: 'contents' }}>
        <DialogTitle>Share event</DialogTitle>
        <DialogContent>
          <Stack spacing={2}>
            {errorMessage && <Alert severity="error">{errorMessage}</Alert>}
            <DialogContentText>
              They see &ldquo;{event.title}&rdquo; once they sign in with this email and verify it, and
              can&rsquo;t change it. No email is sent.
            </DialogContentText>
            {event.series && (
              <ToggleButtonGroup
                exclusive
                fullWidth
                size="small"
                aria-label="Share"
                value={scope}
                // Clicking the selected choice again would clear it; one always applies.
                onChange={(_, value: SeriesScope | null) => {
                  if (value) setScope(value);
                }}
              >
                <ToggleButton value="event">This event</ToggleButton>
                <ToggleButton value="series">All events in the series</ToggleButton>
              </ToggleButtonGroup>
            )}
            <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
              <FormTextField
                control={control}
                name="email"
                label="Email"
                type="email"
                autoComplete="off"
                autoFocus
                fullWidth
                size="small"
              />
              <Button type="submit" variant="contained" loading={isSubmitting} sx={{ flexShrink: 0 }}>
                Share
              </Button>
            </Stack>
            <Box>
              <Typography variant="subtitle2" component="h3">
                Shared with
              </Typography>
              {shares === null ? (
                errorMessage === null && <Skeleton width="60%" />
              ) : shares.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  Nobody yet.
                </Typography>
              ) : (
                <List dense disablePadding>
                  {shares.map((email) => (
                    <ListItem
                      key={email}
                      disableGutters
                      secondaryAction={
                        <IconButton
                          edge="end"
                          aria-label={`Stop sharing with ${email}`}
                          onClick={() => remove(email)}
                          loading={isRemoving && removing === email}
                          disabled={isRemoving}
                        >
                          <PersonRemoveOutlinedIcon fontSize="small" />
                        </IconButton>
                      }
                    >
                      <ListItemText primary={email} slotProps={{ primary: { noWrap: true } }} />
                    </ListItem>
                  ))}
                </List>
              )}
            </Box>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose} color="inherit">
            Done
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
