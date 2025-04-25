CREATE INDEX "event_slug_idx" ON "events" USING btree ("event_slug");--> statement-breakpoint
CREATE INDEX "organizer_id_idx" ON "events" USING btree ("organizer_id");