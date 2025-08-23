ALTER TABLE "event"."events" ALTER COLUMN "venue_name" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."events" ALTER COLUMN "venue_address" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."events" ALTER COLUMN "refund_policy" DROP NOT NULL;