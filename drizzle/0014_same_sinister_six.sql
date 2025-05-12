CREATE SCHEMA "payments";
--> statement-breakpoint
CREATE TYPE "payments"."event_ticket_intent_status" AS ENUM('pending', 'succeeded', 'failed');--> statement-breakpoint
CREATE TABLE "payments"."event_ticket_intent" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"customer_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"ticket_id" uuid NOT NULL,
	"organizer_id" uuid NOT NULL,
	"stripe_intent_id" text NOT NULL,
	"stripe_customer_id" text NOT NULL,
	"tickets" integer NOT NULL,
	"amount" integer NOT NULL,
	"currency" text NOT NULL,
	"status" "payments"."event_ticket_intent_status" DEFAULT 'pending' NOT NULL,
	"failure_reason" text,
	"succeeded_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "payments"."event_ticket_intent" ADD CONSTRAINT "event_ticket_intent_customer_id_users_id_fk" FOREIGN KEY ("customer_id") REFERENCES "user"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments"."event_ticket_intent" ADD CONSTRAINT "event_ticket_intent_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments"."event_ticket_intent" ADD CONSTRAINT "event_ticket_intent_ticket_id_event_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "event"."event_tickets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments"."event_ticket_intent" ADD CONSTRAINT "event_ticket_intent_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "user"."organizers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_ticket_intent_customer_id_idx" ON "payments"."event_ticket_intent" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "event_ticket_intent_event_id_idx" ON "payments"."event_ticket_intent" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "event_ticket_intent_organizer_id_idx" ON "payments"."event_ticket_intent" USING btree ("organizer_id");--> statement-breakpoint
CREATE INDEX "event_ticket_intent_status_idx" ON "payments"."event_ticket_intent" USING btree ("status");