-- CreateTable
CREATE TABLE "event_shares" (
    "id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "event_shares_pkey" PRIMARY KEY ("id")
);

-- Prisma's schema can't express CHECK constraints. Reads match this column against the stored
-- (lower-cased) user email, so a mixed-case row would never be seen. The table is new.
ALTER TABLE "event_shares" ADD CONSTRAINT "event_shares_email_lower_case" CHECK ("email" = lower("email"));

-- CreateIndex
CREATE INDEX "event_shares_email_idx" ON "event_shares"("email");

-- CreateIndex
CREATE UNIQUE INDEX "event_shares_event_id_email_key" ON "event_shares"("event_id", "email");

-- AddForeignKey
ALTER TABLE "event_shares" ADD CONSTRAINT "event_shares_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE;
