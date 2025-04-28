ALTER TABLE "eventsLineUp" ADD COLUMN "performance_order" numeric NOT NULL;--> statement-breakpoint
CREATE INDEX "events_line_up_event_idx" ON "eventsLineUp" USING btree ("event_id");