CREATE TYPE "marketing"."campaign_status" AS ENUM('draft', 'sent');--> statement-breakpoint
CREATE TABLE "marketing"."campaign_contact_lists" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"contact_list_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now(),
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "marketing"."campaign" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"organizer_id" uuid NOT NULL,
	"content" text NOT NULL,
	"status" "marketing"."campaign_status" DEFAULT 'draft' NOT NULL,
	"stats" jsonb DEFAULT '{"emailsSent":0,"smsSent":0,"totalContacts":0,"totalSubscribed":0}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now(),
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "marketing"."campaign_contact_lists" ADD CONSTRAINT "campaign_contact_lists_campaign_id_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "marketing"."campaign"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketing"."campaign_contact_lists" ADD CONSTRAINT "campaign_contact_lists_contact_list_id_campaign_id_fk" FOREIGN KEY ("contact_list_id") REFERENCES "marketing"."campaign"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketing"."campaign" ADD CONSTRAINT "campaign_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "organizer"."organizers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "campaign_contact_lists_unique_idx" ON "marketing"."campaign_contact_lists" USING btree ("campaign_id","contact_list_id");--> statement-breakpoint
CREATE INDEX "campaign_contact_lists_campaign_id_idx" ON "marketing"."campaign_contact_lists" USING btree ("campaign_id");--> statement-breakpoint
CREATE INDEX "campaign_contact_lists_contact_list_id_idx" ON "marketing"."campaign_contact_lists" USING btree ("contact_list_id");--> statement-breakpoint
CREATE INDEX "campaign_organizer_id_idx" ON "marketing"."campaign" USING btree ("organizer_id");