CREATE TABLE "payments"."event_ticket_intent_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"intent_id" uuid NOT NULL,
	"ticket_id" uuid NOT NULL,
	"ticket_quantity" integer NOT NULL,
	"ticket_price" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "payments"."event_ticket_intent_items" ADD CONSTRAINT "event_ticket_intent_items_intent_id_event_ticket_intent_id_fk" FOREIGN KEY ("intent_id") REFERENCES "payments"."event_ticket_intent"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments"."event_ticket_intent_items" ADD CONSTRAINT "event_ticket_intent_items_ticket_id_event_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "event"."event_tickets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_ticket_intent_items_intent_id_idx" ON "payments"."event_ticket_intent_items" USING btree ("intent_id");--> statement-breakpoint
CREATE INDEX "event_ticket_intent_items_ticket_id_idx" ON "payments"."event_ticket_intent_items" USING btree ("ticket_id");