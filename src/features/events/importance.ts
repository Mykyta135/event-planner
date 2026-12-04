import { Importance } from '@/generated/prisma/enums';

/** Lowest to highest; the order every picker and filter shows them in. */
export const IMPORTANCE_LEVELS = Object.values(Importance);

type ImportanceDisplay = {
  label: string;
  /** Toggle colour in filters and the form; `standard` keeps normal events uncoloured. */
  color: 'standard' | 'warning' | 'error';
  /** Key of `palette.marker`, or null: only events that need attention are highlighted. */
  marker: 'important' | 'critical' | null;
};

export const IMPORTANCE_DISPLAY = {
  NORMAL: { label: 'Normal', color: 'standard', marker: null },
  IMPORTANT: { label: 'Important', color: 'warning', marker: 'important' },
  CRITICAL: { label: 'Critical', color: 'error', marker: 'critical' },
} as const satisfies Record<Importance, ImportanceDisplay>;
