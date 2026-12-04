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
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import { useTheme } from '@mui/material/styles';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import useMediaQuery from '@mui/material/useMediaQuery';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { DateTimePicker } from '@mui/x-date-pickers/DateTimePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import {
  add,
  addDays,
  addHours,
  type Duration,
  isValid,
  parseISO,
  setHours,
  startOfDay,
  startOfHour,
} from 'date-fns';
import { useRef, useState, useTransition } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { FormTextField } from '@/components/form-text-field';
import { createEvent, updateEvent, updateEventSeries } from '@/features/events/actions';
import { DeleteEventDialog } from '@/features/events/components/delete-event-dialog';
import { type SeriesScope, SeriesScopeDialog } from '@/features/events/components/series-scope-dialog';
import { ShareDialog } from '@/features/events/components/share-dialog';
import { IMPORTANCE_DISPLAY, IMPORTANCE_LEVELS } from '@/features/events/importance';
import type { EventItem } from '@/features/events/queries';
import {
  browserTimeZone,
  FREQUENCIES,
  FREQUENCY_DISPLAY,
  MAX_REPEAT_INTERVAL,
} from '@/features/events/recurrence';
import { REMINDER_LABELS, REMINDER_OPTIONS, toRemindBefore } from '@/features/events/reminders';
import { type EventFormValues, type EventInput, eventFormSchema, NO_REPEAT } from '@/features/events/schemas';
import { toDayParam } from '@/features/events/search-params';
import type { Frequency } from '@/generated/prisma/enums';

/** What the dialog opens on: an event to edit, or the start time of a new one. */
export type EventFormTarget = { event: EventItem; startsAt?: never } | { event?: never; startsAt: Date };

type EventFormDialogProps = EventFormTarget & {
  /** False when the server can't send reminder emails: the "Remind me" field is hidden then. */
  canRemind: boolean;
  onClose: () => void;
};

/** The default start for a new event created without a date: the next full hour. */
export function nextFullHour(): Date {
  return addHours(startOfHour(new Date()), 1);
}

const DEFAULT_DURATION_HOURS = 1;
const DEFAULT_START_HOUR = 9;

// The last day picked for a new series: a few repeats to start from, which the user narrows.
const DEFAULT_SERIES_SPAN: Record<Frequency, Duration> = {
  DAILY: { months: 1 },
  WEEKLY: { months: 3 },
  MONTHLY: { years: 1 },
  YEARLY: { years: 5 },
};

const REPEAT_INTERVALS = Array.from({ length: MAX_REPEAT_INTERVAL }, (_, index) => index + 1);

type Repeats = EventFormValues['repeats'];

function toRepeats(value: string): Repeats {
  return FREQUENCIES.find((frequency) => frequency === value) ?? NO_REPEAT;
}

/**
 * An all-day event runs from the local midnight of its date to the next one. A series is counted in
 * the browser's time zone, the one the form showed its days in.
 */
function toEventInput({ repeats, interval, until, ...values }: EventFormValues): EventInput {
  const recurrence =
    repeats === NO_REPEAT
      ? null
      : // The schema has checked that a repeating event has a valid last day.
        { frequency: repeats, interval, until: until ? toDayParam(until) : '', timeZone: browserTimeZone() };
  if (!values.isAllDay) return { ...values, recurrence };
  const startsAt = startOfDay(values.startsAt);
  return { ...values, startsAt, endsAt: addDays(startsAt, 1), recurrence };
}

function isSameRule(rule: EventInput['recurrence'], series: EventItem['series']): boolean {
  if (!rule || !series) return rule === series;
  return (
    rule.frequency === series.frequency &&
    rule.interval === series.interval &&
    // A `date` column comes back as UTC midnight.
    rule.until === series.until.toISOString().slice(0, 10)
  );
}

/** Creates an event at `startsAt`, or edits (and deletes) `event`. Mounted only while open. */
export function EventFormDialog({ event, startsAt, canRemind, onClose }: EventFormDialogProps) {
  const isFullScreen = useMediaQuery(useTheme().breakpoints.down('sm'));
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  // An edit to an event in a series waits here while the user picks this event or all of them.
  const [seriesEdit, setSeriesEdit] = useState<EventInput | null>(null);
  const [seriesEditScope, setSeriesEditScope] = useState<SeriesScope | null>(null);
  const [seriesEditError, setSeriesEditError] = useState<string | null>(null);
  const [isSavingSeriesEdit, startSavingSeriesEdit] = useTransition();

  const defaultValues: EventFormValues = event
    ? {
        title: event.title,
        description: event.description ?? '',
        startsAt: event.startsAt,
        endsAt: event.endsAt,
        isAllDay: event.isAllDay,
        importance: event.importance,
        remindBefore: toRemindBefore(event.remindBefore),
        repeats: event.series?.frequency ?? NO_REPEAT,
        interval: event.series?.interval ?? 1,
        // Read as a local day, the way the picker shows days.
        until: event.series ? parseISO(event.series.until.toISOString().slice(0, 10)) : null,
      }
    : {
        title: '',
        description: '',
        startsAt,
        endsAt: addHours(startsAt, DEFAULT_DURATION_HOURS),
        isAllDay: false,
        importance: 'NORMAL',
        remindBefore: null,
        repeats: NO_REPEAT,
        interval: 1,
        until: null,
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
  const repeats = useWatch({ control, name: 'repeats' });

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

  const changeRepeats = (value: Repeats) => {
    setValue('repeats', value);
    const start = getValues('startsAt');
    if (value !== NO_REPEAT && !getValues('until') && isValid(start)) {
      setValue('until', add(start, DEFAULT_SERIES_SPAN[value]));
    }
  };

  const onSubmit = handleSubmit(async (formValues) => {
    const values = toEventInput(formValues);
    if (event?.series) {
      setSeriesEdit(values);
      return;
    }
    // A lone event given a rule becomes a series; there is nothing else to ask about.
    const response = !event
      ? await createEvent(values)
      : values.recurrence
        ? await updateEventSeries({ ...values, id: event.id })
        : await updateEvent({ ...values, id: event.id });
    if ('error' in response) setError('root.server', { message: response.error.message });
    else onClose();
  });

  const saveSeriesEdit = (scope: SeriesScope) =>
    startSavingSeriesEdit(async () => {
      if (!event || !seriesEdit) return;
      setSeriesEditScope(scope);
      const response =
        scope === 'series'
          ? await updateEventSeries({ ...seriesEdit, id: event.id })
          : await updateEvent({ ...seriesEdit, id: event.id });
      if ('error' in response) setSeriesEditError(response.error.message);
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
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <Controller
                control={control}
                name="repeats"
                render={({ field }) => (
                  <TextField
                    select
                    label="Repeats"
                    value={field.value}
                    onChange={({ target }) => changeRepeats(toRepeats(target.value))}
                    inputRef={field.ref}
                    sx={{ minWidth: { sm: 140 } }}
                  >
                    <MenuItem value={NO_REPEAT}>Never</MenuItem>
                    {FREQUENCIES.map((frequency) => (
                      <MenuItem key={frequency} value={frequency}>
                        {FREQUENCY_DISPLAY[frequency].label}
                      </MenuItem>
                    ))}
                  </TextField>
                )}
              />
              {repeats !== NO_REPEAT && (
                <>
                  <Controller
                    control={control}
                    name="interval"
                    render={({ field }) => (
                      <TextField
                        select
                        label="Every"
                        value={field.value}
                        onChange={({ target }) => field.onChange(Number(target.value))}
                        inputRef={field.ref}
                        sx={{ minWidth: { sm: 120 } }}
                      >
                        {REPEAT_INTERVALS.map((interval) => (
                          <MenuItem key={interval} value={interval}>
                            {interval} {FREQUENCY_DISPLAY[repeats].unitLabels[interval === 1 ? 0 : 1]}
                          </MenuItem>
                        ))}
                      </TextField>
                    )}
                  />
                  <LocalizationProvider dateAdapter={AdapterDateFns}>
                    <Controller
                      control={control}
                      name="until"
                      render={({ field, fieldState: { error } }) => (
                        <DatePicker
                          label="Until"
                          value={field.value}
                          onChange={field.onChange}
                          inputRef={field.ref}
                          slotProps={{
                            textField: { fullWidth: true, error: Boolean(error), helperText: error?.message },
                          }}
                        />
                      )}
                    />
                  </LocalizationProvider>
                </>
              )}
            </Stack>
            {canRemind && (
              <Controller
                control={control}
                name="remindBefore"
                render={({ field }) => (
                  <TextField
                    select
                    label="Remind me"
                    helperText="By email"
                    value={field.value ?? ''}
                    // "None" is the empty string, which no option matches.
                    onChange={({ target }) => field.onChange(toRemindBefore(Number(target.value)))}
                    inputRef={field.ref}
                    sx={{ alignSelf: { sm: 'flex-start' }, minWidth: { sm: 220 } }}
                  >
                    <MenuItem value="">None</MenuItem>
                    {REMINDER_OPTIONS.map((minutes) => (
                      <MenuItem key={minutes} value={minutes}>
                        {REMINDER_LABELS[minutes]}
                      </MenuItem>
                    ))}
                  </TextField>
                )}
              />
            )}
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
            <>
              <Button color="error" onClick={() => setIsConfirmingDelete(true)}>
                Delete
              </Button>
              <Button onClick={() => setIsSharing(true)} sx={{ mr: 'auto' }}>
                Share
              </Button>
            </>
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

      {/* Outside the form: React events bubble through portals, so its submit would save this one. */}
      {event && isSharing && <ShareDialog event={event} onClose={() => setIsSharing(false)} />}

      {seriesEdit && (
        <SeriesScopeDialog
          title="Save repeating event"
          eventLabel="This event"
          seriesLabel="All events"
          eventDisabledReason={
            isSameRule(seriesEdit.recurrence, event?.series ?? null)
              ? undefined
              : 'A new repeat rule applies to the whole series.'
          }
          errorMessage={seriesEditError}
          pending={isSavingSeriesEdit ? seriesEditScope : null}
          onChoose={saveSeriesEdit}
          onCancel={() => {
            setSeriesEdit(null);
            setSeriesEditError(null);
          }}
        >
          Save the changes to this event only, or to every event in the series? All events are made again from
          this one, so earlier changes to single events are undone.
        </SeriesScopeDialog>
      )}
    </Dialog>
  );
}
