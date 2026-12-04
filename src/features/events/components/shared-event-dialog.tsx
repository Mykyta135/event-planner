import PeopleAltOutlinedIcon from '@mui/icons-material/PeopleAltOutlined';
import RepeatIcon from '@mui/icons-material/Repeat';
import ScheduleIcon from '@mui/icons-material/Schedule';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { format, isSameDay, parseISO } from 'date-fns';
import { type ReactNode, useState, useTransition } from 'react';
import { ImportanceChip } from '@/features/events/components/importance-chip';
import type { EventItem } from '@/features/events/queries';
import { FREQUENCY_DISPLAY } from '@/features/events/recurrence';
import { removeSharedEvent } from '@/features/events/sharing-actions';

type SharedEventDialogProps = {
  event: EventItem;
  ownerName: string;
  onClose: () => void;
};

function whenText({ startsAt, endsAt, isAllDay }: EventItem): string {
  const day = format(startsAt, 'EEEE d MMMM yyyy');
  if (isAllDay) return `${day}, all day`;
  if (!endsAt) return `${day}, ${format(startsAt, 'HH:mm')}`;
  const end = format(endsAt, isSameDay(startsAt, endsAt) ? 'HH:mm' : 'd MMMM HH:mm');
  return `${day}, ${format(startsAt, 'HH:mm')} – ${end}`;
}

function repeatText(series: NonNullable<EventItem['series']>): string {
  const { unitLabels } = FREQUENCY_DISPLAY[series.frequency];
  const every = series.interval === 1 ? unitLabels[0] : `${series.interval} ${unitLabels[1]}`;
  // A `date` column comes back as UTC midnight; read as a local day, the way the form shows it.
  return `Every ${every} until ${format(parseISO(series.until.toISOString().slice(0, 10)), 'd MMMM yyyy')}`;
}

function DetailRow({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', color: 'text.secondary' }}>
      {icon}
      <Typography variant="body2">{children}</Typography>
    </Stack>
  );
}

/**
 * An event someone else shared with the user. It is theirs to change, so it is shown, not edited;
 * the only action removes it from this user's calendar.
 */
export function SharedEventDialog({ event, ownerName, onClose }: SharedEventDialogProps) {
  const [isRemoving, startRemoving] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const remove = () =>
    startRemoving(async () => {
      const response = await removeSharedEvent({ eventId: event.id });
      if ('error' in response) setErrorMessage(response.error.message);
      else onClose();
    });

  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ overflowWrap: 'anywhere' }}>{event.title}</DialogTitle>
      <DialogContent>
        <Stack spacing={1.5} sx={{ alignItems: 'flex-start' }}>
          {errorMessage && (
            <Alert severity="error" sx={{ alignSelf: 'stretch' }}>
              {errorMessage}
            </Alert>
          )}
          <DetailRow icon={<PeopleAltOutlinedIcon fontSize="small" />}>
            Shared by {ownerName}. Only they can change it.
          </DetailRow>
          <DetailRow icon={<ScheduleIcon fontSize="small" />}>{whenText(event)}</DetailRow>
          {event.series && (
            <DetailRow icon={<RepeatIcon fontSize="small" />}>{repeatText(event.series)}</DetailRow>
          )}
          <ImportanceChip importance={event.importance} />
          {event.description && (
            <Typography sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
              {event.description}
            </Typography>
          )}
        </Stack>
      </DialogContent>
      <DialogActions disableSpacing sx={{ flexWrap: 'wrap', gap: 1, px: 3, pb: 2 }}>
        <Button color="error" onClick={remove} loading={isRemoving} sx={{ mr: 'auto' }}>
          Remove from my calendar
        </Button>
        <Button onClick={onClose} variant="contained">
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
}
