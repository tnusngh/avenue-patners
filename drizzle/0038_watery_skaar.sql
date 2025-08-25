CREATE TABLE "marketing"."campaign_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"include_abandoned_carts" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now(),
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "marketing"."campaign_events" ADD CONSTRAINT "campaign_events_campaign_id_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "marketing"."campaign"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketing"."campaign_events" ADD CONSTRAINT "campaign_events_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "campaign_events_unique_idx" ON "marketing"."campaign_events" USING btree ("campaign_id","event_id");--> statement-breakpoint
CREATE INDEX "campaign_events_campaign_id_idx" ON "marketing"."campaign_events" USING btree ("campaign_id");--> statement-breakpoint
CREATE INDEX "campaign_events_event_id_idx" ON "marketing"."campaign_events" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "campaign_events_abandoned_carts_idx" ON "marketing"."campaign_events" USING btree ("include_abandoned_carts");