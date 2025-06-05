ALTER TABLE "organizer"."organizer_customers" ALTER COLUMN "tickets_bought" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "event"."events" ADD COLUMN "total_earnings" integer DEFAULT 0;