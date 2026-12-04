-- Hand-written, and alone in its migration: CONCURRENTLY can't run in a transaction, and Prisma
-- runs a single-statement migration without one. Only unsent reminders are indexed, so the index
-- stays as small as the queue of reminders waiting to go out.
CREATE INDEX CONCURRENTLY "events_due_reminders_idx" ON "events" ("remind_at") WHERE "reminder_sent_at" IS NULL AND "remind_at" IS NOT NULL;
