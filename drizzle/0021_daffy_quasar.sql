ALTER TABLE "events_line_up" DROP CONSTRAINT "events_line_up_event_id_events_id_fk";
--> statement-breakpoint
ALTER TABLE "events_line_up" ADD CONSTRAINT "events_line_up_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;