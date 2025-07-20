CREATE TYPE "event"."event_ticket_transaction_payment_method" AS ENUM('cash', 'tap_to_pay', 'card');--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" RENAME COLUMN "comp_given_by" TO "walkin_sold_by";--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" DROP CONSTRAINT "event_ticket_transactions_comp_given_by_users_id_fk";
--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" ALTER COLUMN "transaction_type" SET DATA TYPE text;--> statement-breakpoint
UPDATE "event"."event_ticket_transactions" SET "transaction_type" = 'online' WHERE "transaction_type" = 'paid';--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" ALTER COLUMN "transaction_type" SET DEFAULT 'online'::text;--> statement-breakpoint
DROP TYPE "event"."event_ticket_transaction_type";--> statement-breakpoint
CREATE TYPE "event"."event_ticket_transaction_type" AS ENUM('online', 'comp', 'walk_in');--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" ALTER COLUMN "transaction_type" SET DEFAULT 'online'::"event"."event_ticket_transaction_type";--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" ALTER COLUMN "transaction_type" SET DATA TYPE "event"."event_ticket_transaction_type" USING "transaction_type"::"event"."event_ticket_transaction_type";--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" ADD COLUMN "payment_method" "event"."event_ticket_transaction_payment_method" DEFAULT 'card' NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" ADD CONSTRAINT "event_ticket_transactions_walkin_sold_by_users_id_fk" FOREIGN KEY ("walkin_sold_by") REFERENCES "user"."users"("id") ON DELETE no action ON UPDATE no action;