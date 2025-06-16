ALTER TABLE "event"."events" ALTER COLUMN "stats" SET DEFAULT '{"totalOrganizerEarnings":0,"totalPlatformEarnings":0,"totalRefundAmount":0,"successRate":0}'::jsonb;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" ADD COLUMN "customer_first_name" text NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" ADD COLUMN "customer_last_name" text;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" ADD COLUMN "customer_email" text NOT NULL;--> statement-breakpoint
ALTER TABLE "payments"."event_ticket_intent" ADD COLUMN "customer_first_name" text NOT NULL;--> statement-breakpoint
ALTER TABLE "payments"."event_ticket_intent" ADD COLUMN "customer_last_name" text;--> statement-breakpoint
ALTER TABLE "payments"."event_ticket_intent" ADD COLUMN "customer_email" text NOT NULL;