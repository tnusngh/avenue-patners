ALTER TABLE "event"."events" DROP CONSTRAINT "events_event_category_id_event_category_id_fk";
--> statement-breakpoint
ALTER TABLE "event"."events" ADD CONSTRAINT "events_event_category_id_event_category_id_fk" FOREIGN KEY ("event_category_id") REFERENCES "event"."event_category"("id") ON DELETE cascade ON UPDATE no action;