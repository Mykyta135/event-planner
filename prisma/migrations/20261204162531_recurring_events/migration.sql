-- CreateEnum
CREATE TYPE "Frequency" AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY');

-- AlterTable
ALTER TABLE "events" ADD COLUMN     "series_id" UUID;

-- CreateTable
CREATE TABLE "event_series" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "frequency" "Frequency" NOT NULL,
    "interval" INTEGER NOT NULL,
    "starts_at" TIMESTAMPTZ NOT NULL,
    "until" DATE NOT NULL,
    "time_zone" VARCHAR(64) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "event_series_pkey" PRIMARY KEY ("id")
);

-- Prisma's schema can't express CHECK constraints. The table is new, so no row can violate it.
ALTER TABLE "event_series" ADD CONSTRAINT "event_series_interval_range" CHECK ("interval" BETWEEN 1 AND 30);

-- CreateIndex
CREATE INDEX "event_series_user_id_idx" ON "event_series"("user_id");

-- CreateIndex
CREATE INDEX "events_series_id_idx" ON "events"("series_id");

-- AddForeignKey
ALTER TABLE "event_series" ADD CONSTRAINT "event_series_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_series_id_fkey" FOREIGN KEY ("series_id") REFERENCES "event_series"("id") ON DELETE CASCADE ON UPDATE CASCADE;
