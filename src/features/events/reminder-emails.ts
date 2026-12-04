import 'server-only';
import { formatDistanceStrict } from 'date-fns';
import { db } from '@/server/db';
import { appUrl, type EmailMessage, isEmailEnabled, sendEmail } from '@/server/email';
import { env } from '@/server/env';

/** Reminders go out only with email and the scheduler's secret; the form offers them only then. */
export const canSendReminders = isEmailEnabled && env.CRON_SECRET !== undefined;

const MAX_REMINDERS_PER_RUN = 100;
const MAX_SEND_ATTEMPTS = 3;
// A reminder for an event that started longer ago than this is no use any more.
const LATE_LIMIT_MS = 60 * 60 * 1000;
// The scheduler waits 30 s. Past this, the run stops sending and leaves the rest to the next one,
// so a slow Resend can't keep the claimed reminders out of the queue.
const RUN_BUDGET_MS = 15_000;

const UTC_TIME = new Intl.DateTimeFormat('en-GB', { dateStyle: 'full', timeStyle: 'short', timeZone: 'UTC' });

type DueReminder = { id: string; title: string; startsAt: Date; isAllDay: boolean; email: string };

export type ReminderRun = { sent: number; failed: number; deferred: number };

/**
 * Marks up to `MAX_REMINDERS_PER_RUN` due reminders as sent at `now` and returns them with their
 * owner's address. One statement: an overlapping run skips the rows this one has locked, and the
 * outer condition is checked again on rows another run has just claimed, so no reminder is
 * claimed twice. A run that dies before sending loses its reminders rather than sending them twice.
 */
function claimDueReminders(now: Date): Promise<DueReminder[]> {
  return db.$queryRaw<DueReminder[]>`
    WITH claimed AS (
      UPDATE events SET reminder_sent_at = ${now}
      WHERE reminder_sent_at IS NULL AND id IN (
        SELECT id FROM events
        WHERE remind_at <= ${now}
          AND reminder_sent_at IS NULL
          AND reminder_attempts < ${MAX_SEND_ATTEMPTS}
          AND starts_at > ${new Date(now.getTime() - LATE_LIMIT_MS)}
        ORDER BY remind_at
        LIMIT ${MAX_REMINDERS_PER_RUN}
        FOR UPDATE SKIP LOCKED
      )
      RETURNING id, user_id, title, starts_at, is_all_day, remind_at
    )
    SELECT claimed.id, claimed.title, claimed.starts_at AS "startsAt", claimed.is_all_day AS "isAllDay",
      users.email
    FROM claimed JOIN users ON users.id = claimed.user_id
    -- The most overdue first, in case the run runs out of time.
    ORDER BY claimed.remind_at`;
}

/**
 * Gives claims made at `claimedAt` back to the queue. A claim cleared in the meantime, by an edit
 * that moved the event, is left alone.
 */
async function releaseClaims(ids: string[], claimedAt: Date, { isFailure }: { isFailure: boolean }) {
  await db.event.updateMany({
    where: { id: { in: ids }, reminderSentAt: claimedAt },
    data: { reminderSentAt: null, ...(isFailure && { reminderAttempts: { increment: 1 } }) },
  });
}

function reminderEmail({ title, startsAt, isAllDay, email }: DueReminder, now: Date): EmailMessage {
  const distance = formatDistanceStrict(startsAt, now, { addSuffix: true });
  const when = startsAt > now ? `starts ${distance}` : `started ${distance}`;
  // The server doesn't know the owner's time zone. A time is given in UTC; an all-day event starts
  // at the owner's local midnight, which would read as the wrong day in UTC, so it gets none.
  const at = isAllDay ? '' : `, on ${UTC_TIME.format(startsAt)} UTC`;
  return {
    to: email,
    subject: `Reminder: ${title}`,
    text: [
      `“${title}” ${when}${at}.`,
      `Your upcoming events: ${appUrl('/events')}`,
      'You get this email because you set a reminder on this event in Event Planner.',
    ].join('\n\n'),
  };
}

/**
 * Emails the reminders that are due at `now`, each to the owner of its event. A failed send goes
 * back to the queue for the next run, up to `MAX_SEND_ATTEMPTS` times.
 */
export async function sendDueReminders(now = new Date()): Promise<ReminderRun> {
  const deadline = Date.now() + RUN_BUDGET_MS;
  const due = await claimDueReminders(now);
  const run: ReminderRun = { sent: 0, failed: 0, deferred: 0 };

  for (const [index, reminder] of due.entries()) {
    if (Date.now() > deadline) {
      const rest = due.slice(index).map(({ id }) => id);
      await releaseClaims(rest, now, { isFailure: false });
      run.deferred = rest.length;
      break;
    }
    try {
      await sendEmail(reminderEmail(reminder, now));
      run.sent += 1;
    } catch (error) {
      // The event id, not the address: the log holds no personal data.
      console.error(`Reminder email for event ${reminder.id} failed`, error);
      await releaseClaims([reminder.id], now, { isFailure: true });
      run.failed += 1;
    }
  }
  return run;
}
