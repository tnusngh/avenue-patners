CREATE TABLE "eventsLineUp" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"artist_name" text NOT NULL,
	"artist_social" text NOT NULL,
	"artist_flyer" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "events" ALTER COLUMN "event_flyer" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "eventsLineUp" ADD CONSTRAINT "eventsLineUp_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;