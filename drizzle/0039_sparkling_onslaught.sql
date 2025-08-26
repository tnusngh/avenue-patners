CREATE TYPE "marketing"."target_audience" AS ENUM('customers', 'abandoned_carts');--> statement-breakpoint
DROP INDEX IF EXISTS "marketing"."campaign_events_abandoned_carts_idx";--> statement-breakpoint
ALTER TABLE "marketing"."campaign_events" ADD COLUMN "target_audience" "marketing"."target_audience" DEFAULT 'customers' NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "campaign_events_target_audience_idx" ON "marketing"."campaign_events" USING btree ("target_audience");--> statement-breakpoint
ALTER TABLE "marketing"."campaign_events" DROP COLUMN IF EXISTS "include_abandoned_carts";