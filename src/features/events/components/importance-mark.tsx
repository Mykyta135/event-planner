import type { ReactNode } from 'react';
import { Marker } from '@/components/marker';
import { IMPORTANCE_DISPLAY } from '@/features/events/importance';
import type { Importance } from '@/generated/prisma/enums';

type ImportanceMarkProps = { importance: Importance; children: ReactNode };

/** An event title, highlighted only when the event needs attention. */
export function ImportanceMark({ importance, children }: ImportanceMarkProps) {
  const { marker } = IMPORTANCE_DISPLAY[importance];
  return marker ? <Marker color={marker}>{children}</Marker> : children;
}
