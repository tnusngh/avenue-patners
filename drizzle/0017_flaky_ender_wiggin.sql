DROP INDEX "organizer_id_idx";--> statement-breakpoint
CREATE INDEX "event_organizer_id_idx" ON "events" USING btree ("organizer_id");--> statement-breakpoint
CREATE INDEX "event_created_at_idx" ON "events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "event_is_active_idx" ON "events" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "event_name_idx" ON "events" USING btree ("event_name");--> statement-breakpoint
CREATE INDEX "event_is_public_idx" ON "events" USING btree ("is_public");--> statement-breakpoint
CREATE INDEX "event_deleted_at_idx" ON "events" USING btree ("deleted_at");