ALTER TABLE "accounts" ADD COLUMN "email_verified" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- Accounts that existed before verification was introduced are trusted; only
-- self-registrations from this point forward start unverified.
UPDATE "accounts" SET "email_verified" = true;
