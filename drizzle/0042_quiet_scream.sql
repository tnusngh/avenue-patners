ALTER TABLE "event"."event_ticket_transactions" RENAME COLUMN "walkin_sold_by" TO "manual_sell_sold_by";--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" DROP CONSTRAINT "event_ticket_transactions_walkin_sold_by_users_id_fk";
--> statement-breakpoint
-- First, drop the default to avoid casting issues
ALTER TABLE "event"."event_ticket_transactions" ALTER COLUMN "transaction_type" DROP DEFAULT;--> statement-breakpoint
-- Convert to text temporarily
ALTER TABLE "event"."event_ticket_transactions" ALTER COLUMN "transaction_type" SET DATA TYPE text;--> statement-breakpoint
-- Update existing 'walk_in' values to 'manual_sell' in the text column
UPDATE "event"."event_ticket_transactions" SET "transaction_type" = 'manual_sell' WHERE "transaction_type" = 'walk_in';--> statement-breakpoint
-- Rename the enum value
ALTER TYPE "event"."event_ticket_transaction_type" RENAME VALUE 'walk_in' TO 'manual_sell';--> statement-breakpoint
-- Convert back to enum type
ALTER TABLE "event"."event_ticket_transactions" ALTER COLUMN "transaction_type" SET DATA TYPE "event"."event_ticket_transaction_type" USING "transaction_type"::"event"."event_ticket_transaction_type";--> statement-breakpoint
-- Set the default back to the enum type
ALTER TABLE "event"."event_ticket_transactions" ALTER COLUMN "transaction_type" SET DEFAULT 'online'::"event"."event_ticket_transaction_type";--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" ADD CONSTRAINT "event_ticket_transactions_manual_sell_sold_by_users_id_fk" FOREIGN KEY ("manual_sell_sold_by") REFERENCES "user"."users"("id") ON DELETE no action ON UPDATE no action;
