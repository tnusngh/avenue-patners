CREATE TABLE "event"."event_promos_event_tickets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"promo_id" uuid NOT NULL,
	"ticket_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event"."event_promos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizer_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"code" text NOT NULL,
	"discount_type" text NOT NULL,
	"discount_value" numeric NOT NULL,
	"start_time" timestamp with time zone NOT NULL,
	"end_time" timestamp with time zone NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"max_redeem_amount" numeric NOT NULL,
	"total_redeemed" numeric DEFAULT '0' NOT NULL,
	"total_sales" integer DEFAULT 0 NOT NULL,
	"total_revenue" numeric DEFAULT '0' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "event"."event_promos_event_tickets" ADD CONSTRAINT "event_promos_event_tickets_promo_id_event_promos_id_fk" FOREIGN KEY ("promo_id") REFERENCES "event"."event_promos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_promos_event_tickets" ADD CONSTRAINT "event_promos_event_tickets_ticket_id_event_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "event"."event_tickets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_promos" ADD CONSTRAINT "event_promos_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_promos_event_tickets_promo_id_idx" ON "event"."event_promos_event_tickets" USING btree ("promo_id");--> statement-breakpoint
CREATE INDEX "event_promos_event_tickets_ticket_id_idx" ON "event"."event_promos_event_tickets" USING btree ("ticket_id");--> statement-breakpoint
CREATE INDEX "event_promos_event_id_idx" ON "event"."event_promos" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "event_promos_organizer_id_idx" ON "event"."event_promos" USING btree ("organizer_id");--> statement-breakpoint
CREATE INDEX "event_promos_code_idx" ON "event"."event_promos" USING btree ("code");