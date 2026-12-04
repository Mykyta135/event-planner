-- AlterTable
ALTER TABLE "events" ADD COLUMN     "ends_at" TIMESTAMPTZ,
ADD COLUMN     "is_all_day" BOOLEAN NOT NULL DEFAULT false;

-- Prisma's schema can't express CHECK constraints. Existing rows pass both: the new columns are
-- null and false.
ALTER TABLE "events" ADD CONSTRAINT "events_ends_after_start" CHECK ("ends_at" IS NULL OR "ends_at" > "starts_at");
ALTER TABLE "events" ADD CONSTRAINT "events_all_day_has_end" CHECK (NOT "is_all_day" OR "ends_at" IS NOT NULL);
