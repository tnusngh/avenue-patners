CREATE TYPE "marketing"."campaign_intention" AS ENUM('promotion', 'announcement');--> statement-breakpoint
CREATE TABLE "marketing"."campaign_unsubscribes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contact_id" uuid NOT NULL,
	"campaign_id" uuid,
	"organizer_id" uuid,
	"unsubscribed_at" timestamp with time zone DEFAULT now()
);
--> statement-breakpoint
ALTER TABLE "marketing"."campaign" ADD COLUMN "intention" "marketing"."campaign_intention" NOT NULL;--> statement-breakpoint
ALTER TABLE "marketing"."campaign_unsubscribes" ADD CONSTRAINT "campaign_unsubscribes_contact_id_contact_lists_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "marketing"."contact_lists_contacts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketing"."campaign_unsubscribes" ADD CONSTRAINT "campaign_unsubscribes_campaign_id_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "marketing"."campaign"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketing"."campaign_unsubscribes" ADD CONSTRAINT "campaign_unsubscribes_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "organizer"."organizers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "campaign_unsubscribes_contact_id_idx" ON "marketing"."campaign_unsubscribes" USING btree ("contact_id");--> statement-breakpoint
CREATE INDEX "campaign_unsubscribes_campaign_id_idx" ON "marketing"."campaign_unsubscribes" USING btree ("campaign_id");--> statement-breakpoint
CREATE INDEX "campaign_unsubscribes_organizer_id_idx" ON "marketing"."campaign_unsubscribes" USING btree ("organizer_id");--> statement-breakpoint
ALTER TABLE "marketing"."contact_lists_contacts" DROP COLUMN "is_subscribed";