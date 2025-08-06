ALTER TABLE "event"."tracking_links" RENAME TO "event_tracking_links";--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" DROP CONSTRAINT "event_ticket_transactions_tracking_link_id_tracking_links_id_fk";
--> statement-breakpoint
ALTER TABLE "event"."event_tracking_links" DROP CONSTRAINT "tracking_links_event_id_events_id_fk";
--> statement-breakpoint
ALTER TABLE "event"."event_tracking_links" DROP CONSTRAINT "tracking_links_organizer_id_organizers_id_fk";
--> statement-breakpoint
ALTER TABLE "payments"."event_ticket_intent" DROP CONSTRAINT "event_ticket_intent_tracking_link_id_tracking_links_id_fk";
--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" ADD CONSTRAINT "event_ticket_transactions_tracking_link_id_event_tracking_links_id_fk" FOREIGN KEY ("tracking_link_id") REFERENCES "event"."event_tracking_links"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_tracking_links" ADD CONSTRAINT "event_tracking_links_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_tracking_links" ADD CONSTRAINT "event_tracking_links_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "organizer"."organizers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments"."event_ticket_intent" ADD CONSTRAINT "event_ticket_intent_tracking_link_id_event_tracking_links_id_fk" FOREIGN KEY ("tracking_link_id") REFERENCES "event"."event_tracking_links"("id") ON DELETE no action ON UPDATE no action;