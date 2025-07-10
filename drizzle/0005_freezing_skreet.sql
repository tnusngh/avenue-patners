DROP INDEX "marketing"."campaign_unsubscribes_contact_id_idx";--> statement-breakpoint
DROP INDEX "marketing"."campaign_unsubscribes_campaign_id_idx";--> statement-breakpoint
DROP INDEX "marketing"."campaign_unsubscribes_organizer_id_idx";--> statement-breakpoint
CREATE INDEX "unsubscribes_contact_id_idx" ON "marketing"."unsubscribes" USING btree ("contact_id");--> statement-breakpoint
CREATE INDEX "unsubscribes_campaign_id_idx" ON "marketing"."unsubscribes" USING btree ("campaign_id");--> statement-breakpoint
CREATE INDEX "unsubscribes_organizer_id_idx" ON "marketing"."unsubscribes" USING btree ("organizer_id");