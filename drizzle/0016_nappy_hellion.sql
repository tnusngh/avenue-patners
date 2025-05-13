CREATE TYPE "event"."transaction_status" AS ENUM('completed', 'refunded', 'partially_refunded');--> statement-breakpoint
ALTER TYPE "payments"."event_ticket_intent_status" ADD VALUE 'refunded';--> statement-breakpoint
CREATE TABLE "event"."event_ticket_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"ticket_id" uuid NOT NULL,
	"intent_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"organizer_id" uuid NOT NULL,
	"ticket_quantity" integer NOT NULL,
	"total_amount" integer NOT NULL,
	"currency" text NOT NULL,
	"platform_fee" integer NOT NULL,
	"stripe_fee" integer NOT NULL,
	"organizer_share" integer NOT NULL,
	"net_transaction_amount" integer NOT NULL,
	"status" "event"."transaction_status" DEFAULT 'completed' NOT NULL,
	"stripe_charge_id" text NOT NULL,
	"receipt_url" text,
	"refund_amount" integer,
	"refund_reason" text,
	"refund_date" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "event_ticket_transactions_intent_id_unique" UNIQUE("intent_id")
);
--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" ADD CONSTRAINT "event_ticket_transactions_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" ADD CONSTRAINT "event_ticket_transactions_ticket_id_event_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "event"."event_tickets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" ADD CONSTRAINT "event_ticket_transactions_intent_id_event_ticket_intent_id_fk" FOREIGN KEY ("intent_id") REFERENCES "payments"."event_ticket_intent"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" ADD CONSTRAINT "event_ticket_transactions_customer_id_users_id_fk" FOREIGN KEY ("customer_id") REFERENCES "user"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" ADD CONSTRAINT "event_ticket_transactions_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "user"."organizers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_ticket_transaction_event_id_idx" ON "event"."event_ticket_transactions" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "event_ticket_transaction_ticket_id_idx" ON "event"."event_ticket_transactions" USING btree ("ticket_id");--> statement-breakpoint
CREATE INDEX "event_ticket_transaction_customer_id_idx" ON "event"."event_ticket_transactions" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "event_ticket_transaction_organizer_id_idx" ON "event"."event_ticket_transactions" USING btree ("organizer_id");--> statement-breakpoint
CREATE INDEX "event_ticket_transaction_status_idx" ON "event"."event_ticket_transactions" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "event_ticket_transaction_intent_id_idx" ON "event"."event_ticket_transactions" USING btree ("intent_id");