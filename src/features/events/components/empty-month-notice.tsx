import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';

type EmptyMonthNoticeProps = {
  /** Full month name, such as "December". */
  monthName: string;
  hasFilters: boolean;
  onClearFilters: () => void;
};

/** Says why a month grid is blank; a notice rather than a card, so days stay clickable. */
export function EmptyMonthNotice({ monthName, hasFilters, onClearFilters }: EmptyMonthNoticeProps) {
  return (
    // `status`, not Alert's default `alert`: an empty month is news, not an interruption.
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
        ? `No events match in ${monthName}.`
        : `Nothing planned in ${monthName} yet. Pick a day to add an event.`}
    </Alert>
  );
}
