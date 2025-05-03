CREATE INDEX "event_ticket_event_id_idx" ON "event"."event_tickets" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "event_ticket_created_at_idx" ON "event"."event_tickets" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "event_ticket_is_active_idx" ON "event"."event_tickets" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "event_ticket_deleted_at_idx" ON "event"."event_tickets" USING btree ("deleted_at");