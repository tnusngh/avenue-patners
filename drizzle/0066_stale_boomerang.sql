ALTER TABLE "marketing"."campaign_contact_lists" DROP CONSTRAINT "campaign_contact_lists_contact_list_id_campaign_id_fk";
--> statement-breakpoint
ALTER TABLE "marketing"."campaign_contact_lists" ADD CONSTRAINT "campaign_contact_lists_contact_list_id_contact_lists_id_fk" FOREIGN KEY ("contact_list_id") REFERENCES "marketing"."contact_lists"("id") ON DELETE no action ON UPDATE no action;