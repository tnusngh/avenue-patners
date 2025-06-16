ALTER TABLE "event"."event_ticket_transactions" ADD COLUMN "transaction_number" serial NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."events" ADD COLUMN "analytics" jsonb DEFAULT '{"totalOrganizerEarnings":0,"totalPlatformEarnings":0}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."events" DROP COLUMN "total_organizer_earnings";--> statement-breakpoint
ALTER TABLE "event"."events" DROP COLUMN "total_platform_earnings";