-- Drop the default to avoid casting issues
ALTER TABLE "event"."event_ticket_transactions" ALTER COLUMN "transaction_type" DROP DEFAULT;--> statement-breakpoint
-- Convert to text temporarily
ALTER TABLE "event"."event_ticket_transactions" ALTER COLUMN "transaction_type" SET DATA TYPE text;--> statement-breakpoint
-- Update existing 'comp' values to 'manual_sell' in the text column
UPDATE "event"."event_ticket_transactions" SET "transaction_type" = 'manual_sell' WHERE "transaction_type" = 'comp';--> statement-breakpoint
-- Drop and recreate the enum type with new values (only online and manual_sell)
DROP TYPE "event"."event_ticket_transaction_type";--> statement-breakpoint
CREATE TYPE "event"."event_ticket_transaction_type" AS ENUM('online', 'manual_sell');--> statement-breakpoint
-- Convert back to enum type
ALTER TABLE "event"."event_ticket_transactions" ALTER COLUMN "transaction_type" SET DATA TYPE "event"."event_ticket_transaction_type" USING "transaction_type"::"event"."event_ticket_transaction_type";--> statement-breakpoint
-- Set the default back to the enum type
ALTER TABLE "event"."event_ticket_transactions" ALTER COLUMN "transaction_type" SET DEFAULT 'online'::"event"."event_ticket_transaction_type";