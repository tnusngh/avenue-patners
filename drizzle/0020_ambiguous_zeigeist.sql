ALTER TABLE "eventsLineUp" RENAME TO "events_line_up";--> statement-breakpoint
ALTER TABLE "events_line_up" DROP CONSTRAINT "eventsLineUp_event_id_events_id_fk";
--> statement-breakpoint
ALTER TABLE "events_line_up" ADD CONSTRAINT "events_line_up_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;