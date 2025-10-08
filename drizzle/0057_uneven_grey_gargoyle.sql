CREATE TABLE "event"."event_tickets_transactions_qrs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"transaction_id" uuid NOT NULL,
	"ticket_id" uuid NOT NULL,
	"cart_item_id" uuid NOT NULL,
	"ticket_quantity" integer NOT NULL,
	"is_checked_in" boolean DEFAULT false NOT NULL,
	"is_allowed_to_checkin" boolean DEFAULT true NOT NULL,
	"checked_in_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "event"."event_tickets_transactions_qrs" ADD CONSTRAINT "event_tickets_transactions_qrs_transaction_id_event_ticket_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "event"."event_ticket_transactions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_tickets_transactions_qrs" ADD CONSTRAINT "event_tickets_transactions_qrs_ticket_id_event_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "event"."event_tickets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_tickets_transactions_qrs" ADD CONSTRAINT "event_tickets_transactions_qrs_cart_item_id_event_ticket_cart_items_id_fk" FOREIGN KEY ("cart_item_id") REFERENCES "event"."event_ticket_cart_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_tickets_transactions_qrs" ADD CONSTRAINT "event_tickets_transactions_qrs_checked_in_by_users_id_fk" FOREIGN KEY ("checked_in_by") REFERENCES "user"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_tickets_transactions_qrs_transaction_id_idx" ON "event"."event_tickets_transactions_qrs" USING btree ("transaction_id");--> statement-breakpoint
CREATE INDEX "event_tickets_transactions_qrs_ticket_id_idx" ON "event"."event_tickets_transactions_qrs" USING btree ("ticket_id");--> statement-breakpoint
CREATE INDEX "event_tickets_transactions_qrs_cart_item_id_idx" ON "event"."event_tickets_transactions_qrs" USING btree ("cart_item_id");--> statement-breakpoint
CREATE INDEX "event_tickets_transactions_qrs_checked_in_by_idx" ON "event"."event_tickets_transactions_qrs" USING btree ("checked_in_by");--> statement-breakpoint
CREATE INDEX "event_tickets_transactions_qrs_is_checked_in_idx" ON "event"."event_tickets_transactions_qrs" USING btree ("is_checked_in");