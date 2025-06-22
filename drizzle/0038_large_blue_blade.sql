CREATE INDEX "event_checkins_items_ticket_id_idx" ON "event"."event_checkins_items" USING btree ("ticket_id");--> statement-breakpoint
CREATE INDEX "event_checkins_items_cart_item_id_idx" ON "event"."event_checkins_items" USING btree ("cart_item_id");--> statement-breakpoint
CREATE INDEX "event_checkins_items_checkin_id_idx" ON "event"."event_checkins_items" USING btree ("checkin_id");