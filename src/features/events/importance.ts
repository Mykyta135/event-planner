import { Importance } from '@/generated/prisma/enums';

/** Lowest to highest; the order every picker and filter shows them in. */
export const IMPORTANCE_LEVELS = Object.values(Importance);

/** `color` is a theme palette key, so every view draws a level with the same colour. */
export const IMPORTANCE_DISPLAY = {
  NORMAL: { label: 'Normal', color: 'info' },
  IMPORTANT: { label: 'Important', color: 'warning' },
  CRITICAL: { label: 'Critical', color: 'error' },
} as const satisfies Record<Importance, { label: string; color: 'info' | 'warning' | 'error' }>;
