import RepeatIcon from '@mui/icons-material/Repeat';

/** Marks an event that belongs to a series, after its title. */
export function SeriesIcon() {
  return (
    <RepeatIcon
      titleAccess="Repeats"
      sx={{ fontSize: '1em', verticalAlign: '-0.125em', ml: 0.5, color: 'text.secondary' }}
    />
  );
}
