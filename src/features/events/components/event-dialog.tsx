import { EventFormDialog, type EventFormTarget } from '@/features/events/components/event-form-dialog';
import { SharedEventDialog } from '@/features/events/components/shared-event-dialog';

type EventDialogProps = EventFormTarget & { canRemind: boolean; onClose: () => void };

/**
 * Opens the user's own event, or a new one, for editing; an event shared with them read-only.
 * Reminders go to the owner only, so the shared view has none.
 */
export function EventDialog({ canRemind, onClose, ...target }: EventDialogProps) {
  if (target.event?.sharedBy) {
    return <SharedEventDialog event={target.event} ownerName={target.event.sharedBy} onClose={onClose} />;
  }
  return <EventFormDialog {...target} canRemind={canRemind} onClose={onClose} />;
}
