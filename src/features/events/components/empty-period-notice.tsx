import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';

type EmptyPeriodNoticeProps = {
  /** Where in time the calendar is, ready for a sentence: "in March", "on 4 December". */
  period: string;
  hasFilters: boolean;
  onClearFilters: () => void;
};

/** Says why the calendar is blank; a notice rather than a card, so the grid stays clickable. */
export function EmptyPeriodNotice({ period, hasFilters, onClearFilters }: EmptyPeriodNoticeProps) {
  return (
    // `status`, not Alert's default `alert`: an empty period is news, not an interruption.
    <Alert
      role="status"
      severity="info"
      variant="outlined"
      sx={{ bgcolor: 'background.paper', alignItems: 'center' }}
      action={
        hasFilters && (
          <Button color="inherit" size="small" onClick={onClearFilters}>
            Clear filters
          </Button>
        )
      }
    >
      {hasFilters
        ? `No events match ${period}.`
        : `Nothing planned ${period} yet. Click the calendar to add an event.`}
    </Alert>
  );
}
