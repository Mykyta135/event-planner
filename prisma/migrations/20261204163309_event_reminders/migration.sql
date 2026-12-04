-- AlterTable
ALTER TABLE "events" ADD COLUMN     "remind_at" TIMESTAMPTZ,
ADD COLUMN     "remind_before" INTEGER,
ADD COLUMN     "reminder_attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "reminder_sent_at" TIMESTAMPTZ;

-- Prisma's schema can't express CHECK constraints. Existing rows pass both: the new columns are null.
ALTER TABLE "events" ADD CONSTRAINT "events_remind_before_options" CHECK ("remind_before" IN (10, 60, 1440));
ALTER TABLE "events" ADD CONSTRAINT "events_remind_at_with_remind_before" CHECK (("remind_before" IS NULL) = ("remind_at" IS NULL));
