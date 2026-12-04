import { z } from 'zod';
import { Importance } from '@/generated/prisma/enums';

export const SEARCH_QUERY_MAX_LENGTH = 100;

export const eventFormSchema = z.object({
  title: z.string().trim().min(1, 'Enter a title').max(120, 'Use at most 120 characters'),
  description: z.string().trim().max(2000, 'Use at most 2000 characters'),
  startsAt: z.date({ error: 'Pick a date and time' }),
  importance: z.enum(Importance),
});

export const createEventInputSchema = eventFormSchema;

export const updateEventInputSchema = eventFormSchema.extend({ id: z.uuid() });

export const deleteEventInputSchema = z.object({ id: z.uuid() });

export type EventFormValues = z.input<typeof eventFormSchema>;
