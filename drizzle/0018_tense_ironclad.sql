CREATE TABLE "events_line_up" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"artist_name" text NOT NULL,
	"artist_social" text NOT NULL,
	"artist_flyer" text NOT NULL,
	"performance_order" numeric NOT NULL
);
--> statement-breakpoint
ALTER TABLE "events" ALTER COLUMN "event_flyer" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "events_line_up" ADD CONSTRAINT "events_line_up_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "events_line_up_event_idx" ON "events_line_up" USING btree ("event_id");