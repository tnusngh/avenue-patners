ALTER TABLE "event"."events" RENAME COLUMN "category" TO "event_category_id";--> statement-breakpoint
ALTER TABLE "event"."events" ADD CONSTRAINT "events_event_category_id_event_category_id_fk" FOREIGN KEY ("event_category_id") REFERENCES "event"."event_category"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_start_date_idx" ON "event"."events" USING btree ("start_date");--> statement-breakpoint
CREATE INDEX "event_end_date_idx" ON "event"."events" USING btree ("end_date");--> statement-breakpoint
CREATE INDEX "event_category_idx" ON "event"."events" USING btree ("event_category_id");