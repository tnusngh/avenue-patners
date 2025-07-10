ALTER TABLE "marketing"."campaign_unsubscribes" RENAME TO "unsubscribes";--> statement-breakpoint
ALTER TABLE "marketing"."unsubscribes" DROP CONSTRAINT "campaign_unsubscribes_contact_id_contact_lists_contacts_id_fk";
--> statement-breakpoint
ALTER TABLE "marketing"."unsubscribes" DROP CONSTRAINT "campaign_unsubscribes_campaign_id_campaign_id_fk";
--> statement-breakpoint
ALTER TABLE "marketing"."unsubscribes" DROP CONSTRAINT "campaign_unsubscribes_organizer_id_organizers_id_fk";
--> statement-breakpoint
ALTER TABLE "marketing"."unsubscribes" ADD CONSTRAINT "unsubscribes_contact_id_contact_lists_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "marketing"."contact_lists_contacts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketing"."unsubscribes" ADD CONSTRAINT "unsubscribes_campaign_id_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "marketing"."campaign"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketing"."unsubscribes" ADD CONSTRAINT "unsubscribes_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "organizer"."organizers"("id") ON DELETE no action ON UPDATE no action;