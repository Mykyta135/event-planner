import Chip from '@mui/material/Chip';
import { IMPORTANCE_DISPLAY } from '@/features/events/importance';
import type { Importance } from '@/generated/prisma/enums';

export function ImportanceChip({ importance }: { importance: Importance }) {
  const { label, color } = IMPORTANCE_DISPLAY[importance];
  return <Chip label={label} color={color} size="small" variant="outlined" />;
}
