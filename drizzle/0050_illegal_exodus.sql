CREATE TYPE "event"."event_status" AS ENUM('draft', 'published', 'cancelled');--> statement-breakpoint
ALTER TABLE "event"."events" ADD COLUMN "status" "event"."event_status" DEFAULT 'published' NOT NULL;--> statement-breakpoint
CREATE INDEX "event_status_idx" ON "event"."events" USING btree ("status");