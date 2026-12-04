import PeopleAltOutlinedIcon from '@mui/icons-material/PeopleAltOutlined';

/**
 * Marks an event someone else shared with the user, after its title; the tooltip names the owner.
 * The user's own events (no owner name) need no mark.
 */
export function SharedIcon({ ownerName }: { ownerName: string | null }) {
  if (!ownerName) return null;
  return (
    <PeopleAltOutlinedIcon
      titleAccess={`Shared by ${ownerName}`}
      sx={{ fontSize: '1em', verticalAlign: '-0.125em', ml: 0.5, color: 'text.secondary' }}
    />
  );
}
