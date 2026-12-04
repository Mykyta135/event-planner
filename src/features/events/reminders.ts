/** How long before an event its reminder email goes out, in minutes. The CHECK allows only these. */
export const REMINDER_OPTIONS = [10, 60, 1440] as const;

export type RemindBefore = (typeof REMINDER_OPTIONS)[number];

export const REMINDER_LABELS: Record<RemindBefore, string> = {
  10: '10 minutes before',
  60: '1 hour before',
  1440: '1 day before',
};

/** `minutes` as a reminder option, or null for none or a value that isn't one. */
export function toRemindBefore(minutes: number | null): RemindBefore | null {
  return REMINDER_OPTIONS.find((option) => option === minutes) ?? null;
}

/** When the reminder of an event at `startsAt` is due; null without a reminder. */
export function remindAtFor(startsAt: Date, remindBefore: number | null): Date | null {
  return remindBefore === null ? null : new Date(startsAt.getTime() - remindBefore * 60_000);
}
