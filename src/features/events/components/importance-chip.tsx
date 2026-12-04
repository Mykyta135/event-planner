import Chip from '@mui/material/Chip';
import { IMPORTANCE_DISPLAY } from '@/features/events/importance';
import type { Importance } from '@/generated/prisma/enums';

/** Names the level in words, so importance never depends on colour alone. Normal needs no label. */
export function ImportanceChip({ importance }: { importance: Importance }) {
  const { label, marker } = IMPORTANCE_DISPLAY[importance];
  if (!marker) return null;
  return (
    <Chip
      label={label}
      size="small"
      sx={{ bgcolor: `marker.${marker}`, color: 'text.primary', fontWeight: 600, borderRadius: 1 }}
    />
  );
}
