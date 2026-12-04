import { email } from '@/features/auth/schemas';
import { z } from '@/lib/zod';

/** Enough for a family or a team; it also bounds what one event can hand out. */
export const MAX_SHARES_PER_EVENT = 20;

/** Whether a share change is for this event alone or every event in its series. */
const shareScopeSchema = z.enum(['event', 'series']);

export const shareFormSchema = z.object({ email });

export const shareEventInputSchema = shareFormSchema.extend({ eventId: z.uuid(), scope: shareScopeSchema });

export const unshareEventInputSchema = shareEventInputSchema;

export const listEventSharesInputSchema = z.object({ eventId: z.uuid() });

export const removeSharedEventInputSchema = listEventSharesInputSchema;

export type ShareFormValues = z.input<typeof shareFormSchema>;
