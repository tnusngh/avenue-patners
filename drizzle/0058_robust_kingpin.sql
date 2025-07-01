CREATE TYPE "payments"."event_ticket_transaction_refund_status" AS ENUM('pending', 'succeeded', 'failed', 'canceled', 'requires_action');--> statement-breakpoint
CREATE TABLE "payments"."event_ticket_transaction_refund" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"transaction_id" uuid NOT NULL,
	"intent_id" uuid NOT NULL,
	"stripe_refund_id" text NOT NULL,
	"status" "payments"."event_ticket_transaction_refund_status" DEFAULT 'pending' NOT NULL,
	"reason" text NOT NULL,
	"amount" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "payments"."event_ticket_transaction_refund" ADD CONSTRAINT "event_ticket_transaction_refund_transaction_id_event_ticket_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "event"."event_ticket_transactions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments"."event_ticket_transaction_refund" ADD CONSTRAINT "event_ticket_transaction_refund_intent_id_event_ticket_intent_id_fk" FOREIGN KEY ("intent_id") REFERENCES "payments"."event_ticket_intent"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_ticket_transaction_refund_transaction_id_idx" ON "payments"."event_ticket_transaction_refund" USING btree ("transaction_id");--> statement-breakpoint
CREATE INDEX "event_ticket_transaction_refund_intent_id_idx" ON "payments"."event_ticket_transaction_refund" USING btree ("intent_id");--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" DROP COLUMN "refund_reason";--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" DROP COLUMN "refunded_at";