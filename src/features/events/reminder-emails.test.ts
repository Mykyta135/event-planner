import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sendDueReminders } from '@/features/events/reminder-emails';
import { remindAtFor } from '@/features/events/reminders';
import { db } from '@/server/db';
import type { EmailMessage } from '@/server/email';
import { createTestUser } from '../../../tests/fixtures';

const { sendEmail } = vi.hoisted(() => ({ sendEmail: vi.fn<(message: EmailMessage) => Promise<void>>() }));
vi.mock('@/server/email', () => ({
  isEmailEnabled: true,
  sendEmail,
  appUrl: (path: string) => `https://planner.example.com${path}`,
}));

const MINUTE = 60_000;

let ann: string;
let bob: string;

/** An event of `userId` that starts in `minutes` (negative: started that long ago). */
function createRemindedEvent(userId: string, title: string, minutes: number, remindBefore = 10) {
  const startsAt = new Date(Date.now() + minutes * MINUTE);
  return db.event.create({
    data: { userId, title, startsAt, remindBefore, remindAt: remindAtFor(startsAt, remindBefore) },
  });
}

function sentMessages(): EmailMessage[] {
  return sendEmail.mock.calls.map(([message]) => message);
}

beforeEach(async () => {
  sendEmail.mockReset().mockResolvedValue();
  ann = await createTestUser('Ann');
  bob = await createTestUser('Bob');
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('sendDueReminders', () => {
  it('emails each due reminder to the owner of its event, once', async () => {
    await createRemindedEvent(ann, 'Dentist', 5);
    await createRemindedEvent(bob, 'Gym', 5);
    await createRemindedEvent(ann, 'Not yet due', 120, 60);
    await db.event.create({ data: { userId: ann, title: 'No reminder', startsAt: new Date() } });

    expect(await sendDueReminders()).toEqual({ sent: 2, failed: 0, deferred: 0 });

    const byAddress = new Map(sentMessages().map((message) => [message.to, message]));
    expect(byAddress.get('ann@example.com')).toMatchObject({ subject: 'Reminder: Dentist' });
    expect(byAddress.get('ann@example.com')?.text).toContain('“Dentist” starts in 5 minutes');
    expect(byAddress.get('ann@example.com')?.text).toContain('https://planner.example.com/events');
    expect(byAddress.get('ann@example.com')?.text).not.toContain('Gym');
    expect(byAddress.get('bob@example.com')).toMatchObject({ subject: 'Reminder: Gym' });

    expect(await sendDueReminders()).toEqual({ sent: 0, failed: 0, deferred: 0 });
    expect(sendEmail).toHaveBeenCalledTimes(2);
  });

  it('sends each reminder once when two runs overlap', async () => {
    for (const title of ['One', 'Two', 'Three', 'Four', 'Five']) await createRemindedEvent(ann, title, 5);

    const runs = await Promise.all([sendDueReminders(), sendDueReminders()]);

    expect(runs.reduce((total, run) => total + run.sent, 0)).toBe(5);
    expect(
      sentMessages()
        .map((message) => message.subject)
        .sort(),
    ).toEqual(['Reminder: Five', 'Reminder: Four', 'Reminder: One', 'Reminder: Three', 'Reminder: Two']);
  });

  it('still sends a late reminder, but not for an event that started over an hour ago', async () => {
    await createRemindedEvent(ann, 'Started', -30);
    await createRemindedEvent(ann, 'Long gone', -61);

    expect(await sendDueReminders()).toMatchObject({ sent: 1 });
    expect(sentMessages()).toMatchObject([{ subject: 'Reminder: Started' }]);
    expect(sentMessages()[0]?.text).toContain('started 30 minutes ago');
  });

  it('retries a failed send on the next runs, three times in all, without logging the address', async () => {
    const { id } = await createRemindedEvent(ann, 'Dentist', 5);
    sendEmail.mockRejectedValue(new Error('Resend refused the email with status 500'));
    const logError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    for (let run = 1; run <= 3; run += 1) {
      expect(await sendDueReminders()).toEqual({ sent: 0, failed: 1, deferred: 0 });
      expect(await db.event.findUniqueOrThrow({ where: { id } })).toMatchObject({
        reminderSentAt: null,
        reminderAttempts: run,
      });
    }
    expect(await sendDueReminders()).toEqual({ sent: 0, failed: 0, deferred: 0 });
    expect(sendEmail).toHaveBeenCalledTimes(3);
    expect(JSON.stringify(logError.mock.calls.flat().map(String))).not.toContain('ann@example.com');
  });

  it('puts back the reminders it has no time left for, without counting an attempt', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    await createRemindedEvent(ann, 'First', 5);
    await createRemindedEvent(ann, 'Second', 6);
    // A slow send uses up the run's time.
    sendEmail.mockImplementation(() => {
      vi.setSystemTime(Date.now() + MINUTE);
      return Promise.resolve();
    });

    expect(await sendDueReminders()).toEqual({ sent: 1, failed: 0, deferred: 1 });
    expect(await db.event.findFirstOrThrow({ where: { title: 'Second' } })).toMatchObject({
      reminderSentAt: null,
      reminderAttempts: 0,
    });
  });
});
