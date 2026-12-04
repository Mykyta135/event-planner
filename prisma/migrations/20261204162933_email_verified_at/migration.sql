-- AlterTable
ALTER TABLE "users" ADD COLUMN     "email_verified_at" TIMESTAMPTZ;

-- Accounts without a password were all created through Google, which admits only emails it has
-- verified. Password accounts stay unverified until their owner opens a link.
UPDATE "users" SET "email_verified_at" = now() WHERE "password_hash" IS NULL;
