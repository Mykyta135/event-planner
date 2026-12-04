import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControl from '@mui/material/FormControl';
import FormControlLabel from '@mui/material/FormControlLabel';
import FormLabel from '@mui/material/FormLabel';
import Stack from '@mui/material/Stack';
import { useTheme } from '@mui/material/styles';
import Switch from '@mui/material/Switch';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import useMediaQuery from '@mui/material/useMediaQuery';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { DateTimePicker } from '@mui/x-date-pickers/DateTimePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { addDays, addHours, isValid, setHours, startOfDay, startOfHour } from 'date-fns';
import { useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { FormTextField } from '@/components/form-text-field';
import { createEvent, updateEvent } from '@/features/events/actions';
import { DeleteEventDialog } from '@/features/events/components/delete-event-dialog';
import { IMPORTANCE_DISPLAY, IMPORTANCE_LEVELS } from '@/features/events/importance';
import type { EventItem } from '@/features/events/queries';
import { type EventFormValues, type EventInput, eventFormSchema } from '@/features/events/schemas';

/** What the dialog opens on: an event to edit, or the start time of a new one. */
export type EventFormTarget = { event: EventItem; startsAt?: never } | { event?: never; startsAt: Date };

type EventFormDialogProps = EventFormTarget & { onClose: () => void };

/** The default start for a new event created without a date: the next full hour. */
export function nextFullHour(): Date {
  return addHours(startOfHour(new Date()), 1);
}

const DEFAULT_DURATION_HOURS = 1;
const DEFAULT_START_HOUR = 9;

/** An all-day event runs from the local midnight of its date to the next one. */
function toEventInput(values: EventFormValues): EventInput {
  if (!values.isAllDay) return values;
  const startsAt = startOfDay(values.startsAt);
  return { ...values, startsAt, endsAt: addDays(startsAt, 1) };
}

/** Creates an event at `startsAt`, or edits (and deletes) `event`. Mounted only while open. */
export function EventFormDialog({ event, startsAt, onClose }: EventFormDialogProps) {
  const isFullScreen = useMediaQuery(useTheme().breakpoints.down('sm'));
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

  const defaultValues: EventFormValues = event
    ? {
        title: event.title,
        description: event.description ?? '',
        startsAt: event.startsAt,
        endsAt: event.endsAt,
        isAllDay: event.isAllDay,
        importance: event.importance,
      }
    : {
        title: '',
        description: '',
        startsAt,
        endsAt: addHours(startsAt, DEFAULT_DURATION_HOURS),
        isAllDay: false,
        importance: 'NORMAL',
      };

  const {
    control,
    handleSubmit,
    getValues,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(eventFormSchema), defaultValues });
  const isAllDay = useWatch({ control, name: 'isAllDay' });

  // A new start moves the end with it, so the event keeps its length. Measured from the last valid
  // start: typing a date passes through invalid ones, such as day "0" on the way to "09".
  const lastValidStart = useRef(defaultValues.startsAt);
  const moveEndWith = (start: Date | null) => {
    if (!start || !isValid(start)) return;
    const endsAt = getValues('endsAt');
    if (endsAt && isValid(endsAt)) {
      setValue('endsAt', new Date(start.getTime() + endsAt.getTime() - lastValidStart.current.getTime()));
    }
    lastValidStart.current = start;
  };

  // Back from all-day, the event gets a time again: the default start hour, for the default length.
  const changeAllDay = (isOn: boolean) => {
    setValue('isAllDay', isOn);
    if (isOn) return;
    const start = setHours(startOfDay(getValues('startsAt')), DEFAULT_START_HOUR);
    lastValidStart.current = start;
    setValue('startsAt', start);
    setValue('endsAt', addHours(start, DEFAULT_DURATION_HOURS));
  };

  const onSubmit = handleSubmit(async (formValues) => {
    const values = toEventInput(formValues);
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
            <LocalizationProvider dateAdapter={AdapterDateFns}>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <Controller
                  control={control}
                  name="startsAt"
                  render={({ field, fieldState: { error } }) => {
                    const pickerProps = {
                      value: field.value,
                      onChange: (start: Date | null) => {
                        moveEndWith(start);
                        field.onChange(start);
                      },
                      inputRef: field.ref,
                      slotProps: {
                        textField: { fullWidth: true, error: Boolean(error), helperText: error?.message },
                      },
                    };
                    return isAllDay ? (
                      <DatePicker label="Date" {...pickerProps} />
                    ) : (
                      <DateTimePicker label="Starts" ampm={false} {...pickerProps} />
                    );
                  }}
                />
                {!isAllDay && (
                  <Controller
                    control={control}
                    name="endsAt"
                    render={({ field, fieldState: { error } }) => (
                      <DateTimePicker
                        label="Ends"
                        value={field.value}
                        onChange={field.onChange}
                        inputRef={field.ref}
                        ampm={false}
                        slotProps={{
                          // Clearing leaves an event with only a start, as events made before ends existed.
                          field: { clearable: true },
                          textField: {
                            fullWidth: true,
                            error: Boolean(error),
                            helperText: error?.message,
                          },
                        }}
                      />
                    )}
                  />
                )}
              </Stack>
            </LocalizationProvider>
            <Controller
              control={control}
              name="isAllDay"
              render={({ field }) => (
                <FormControlLabel
                  label="All day"
                  control={
                    <Switch
                      checked={field.value}
                      onChange={(_, isOn) => changeAllDay(isOn)}
                      slotProps={{ input: { ref: field.ref } }}
                    />
                  }
                  sx={{ alignSelf: 'flex-start', mt: -1 }}
                />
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
