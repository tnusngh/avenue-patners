ALTER TABLE "event"."event_ticket_transactions" ALTER COLUMN "customer_email" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "payments"."event_ticket_intent" ALTER COLUMN "customer_email" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."events" DROP COLUMN "is_discoverable";