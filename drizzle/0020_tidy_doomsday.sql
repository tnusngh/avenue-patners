ALTER TABLE "event"."event_checkins" ALTER COLUMN "customer_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_cart" ALTER COLUMN "customer_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "payments"."event_ticket_intent" ALTER COLUMN "customer_id" DROP NOT NULL;