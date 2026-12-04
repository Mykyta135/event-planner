import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControl from '@mui/material/FormControl';
import FormLabel from '@mui/material/FormLabel';
import Stack from '@mui/material/Stack';
import { useTheme } from '@mui/material/styles';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import useMediaQuery from '@mui/material/useMediaQuery';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { DateTimePicker } from '@mui/x-date-pickers/DateTimePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { addHours, startOfHour } from 'date-fns';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { FormTextField } from '@/components/form-text-field';
import { createEvent, updateEvent } from '@/features/events/actions';
import { DeleteEventDialog } from '@/features/events/components/delete-event-dialog';
import { IMPORTANCE_DISPLAY, IMPORTANCE_LEVELS } from '@/features/events/importance';
import type { EventItem } from '@/features/events/queries';
import { eventFormSchema, type EventFormValues } from '@/features/events/schemas';

/** What the dialog opens on: an event to edit, or the start time of a new one. */
export type EventFormTarget = { event: EventItem; startsAt?: never } | { event?: never; startsAt: Date };

type EventFormDialogProps = EventFormTarget & { onClose: () => void };

/** The default start for a new event created without a date: the next full hour. */
export function nextFullHour(): Date {
  return addHours(startOfHour(new Date()), 1);
}

/** Creates an event at `startsAt`, or edits (and deletes) `event`. Mounted only while open. */
export function EventFormDialog({ event, startsAt, onClose }: EventFormDialogProps) {
  const isFullScreen = useMediaQuery(useTheme().breakpoints.down('sm'));
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

  const defaultValues: EventFormValues = event
    ? { ...event, description: event.description ?? '' }
    : { title: '', description: '', startsAt, importance: 'NORMAL' };

  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(eventFormSchema), defaultValues });

  const onSubmit = handleSubmit(async (values) => {
    const response = event ? await updateEvent({ ...values, id: event.id }) : await createEvent(values);
    if ('error' in response) setError('root.server', { message: response.error.message });
    else onClose();
  });

  return (
    <Dialog open onClose={onClose} fullScreen={isFullScreen} maxWidth="sm" fullWidth>
      <Box component="form" noValidate onSubmit={onSubmit} sx={{ display: 'contents' }}>
        <DialogTitle>{event ? 'Edit event' : 'New event'}</DialogTitle>
        <DialogContent>
          <Stack spacing={2.5} sx={{ pt: 1 }}>
            {errors.root?.server && <Alert severity="error">{errors.root.server.message}</Alert>}
            <FormTextField control={control} name="title" label="Title" autoFocus fullWidth />
            <Controller
              control={control}
              name="startsAt"
              render={({ field, fieldState: { error } }) => (
                <LocalizationProvider dateAdapter={AdapterDateFns}>
                  <DateTimePicker
                    label="Date and time"
                    value={field.value}
                    onChange={field.onChange}
                    inputRef={field.ref}
                    ampm={false}
                    slotProps={{
                      textField: { fullWidth: true, error: Boolean(error), helperText: error?.message },
                    }}
                  />
                </LocalizationProvider>
              )}
            />
            <Controller
              control={control}
              name="importance"
              render={({ field }) => (
                <FormControl>
                  <FormLabel sx={{ mb: 1 }}>Importance</FormLabel>
                  <ToggleButtonGroup
                    exclusive
                    fullWidth
                    size="small"
                    value={field.value}
                    // Clicking the selected level again would clear it; importance is required.
                    onChange={(_, value: EventFormValues['importance'] | null) => {
                      if (value) field.onChange(value);
                    }}
                  >
                    {IMPORTANCE_LEVELS.map((level) => (
                      <ToggleButton key={level} value={level} color={IMPORTANCE_DISPLAY[level].color}>
                        {IMPORTANCE_DISPLAY[level].label}
                      </ToggleButton>
                    ))}
                  </ToggleButtonGroup>
                </FormControl>
              )}
            />
            <FormTextField
              control={control}
              name="description"
              label="Description"
              multiline
              minRows={3}
              fullWidth
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          {event && (
            <Button color="error" onClick={() => setIsConfirmingDelete(true)} sx={{ mr: 'auto' }}>
              Delete
            </Button>
          )}
          <Button onClick={onClose} color="inherit">
            Cancel
          </Button>
          <Button type="submit" variant="contained" loading={isSubmitting}>
            {event ? 'Save' : 'Create'}
          </Button>
        </DialogActions>
      </Box>

      {event && isConfirmingDelete && (
        <DeleteEventDialog event={event} onCancel={() => setIsConfirmingDelete(false)} onDeleted={onClose} />
      )}
    </Dialog>
  );
}
