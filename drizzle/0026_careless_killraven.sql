ALTER TYPE "organizer"."permission_key" ADD VALUE 'marketing.tracking.links.create';--> statement-breakpoint
ALTER TYPE "organizer"."permission_key" ADD VALUE 'marketing.tracking.links.read';--> statement-breakpoint
ALTER TYPE "organizer"."permission_key" ADD VALUE 'marketing.tracking.links.update';--> statement-breakpoint
ALTER TYPE "organizer"."permission_key" ADD VALUE 'marketing.tracking.links.delete';--> statement-breakpoint
CREATE TABLE "marketing"."tracking_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"link" text NOT NULL,
	"title" text NOT NULL,
	"event_id" uuid,
	"organizer_id" uuid,
	"stats" jsonb DEFAULT '{"totalRevenueAmount":0,"totalTicketsSold":0}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "marketing"."tracking_links" ADD CONSTRAINT "tracking_links_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketing"."tracking_links" ADD CONSTRAINT "tracking_links_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "organizer"."organizers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_tracking_links_event_id" ON "marketing"."tracking_links" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "idx_tracking_links_organizer_id" ON "marketing"."tracking_links" USING btree ("organizer_id");--> statement-breakpoint
CREATE INDEX "idx_tracking_links_link" ON "marketing"."tracking_links" USING btree ("link");