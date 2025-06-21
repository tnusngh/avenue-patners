CREATE TYPE "event"."event_ticket_checkin_status" AS ENUM('pending', 'partial', 'complete');--> statement-breakpoint
CREATE TABLE "event"."event_checkins_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ticket_id" uuid NOT NULL,
	"cart_item_id" uuid NOT NULL,
	"checkin_id" uuid NOT NULL,
	"checkin_quantity" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "event"."event_checkins" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"transaction_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"checkin_quantity" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" ADD COLUMN "checkin_status" "event"."event_ticket_checkin_status" DEFAULT 'pending' NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" ADD COLUMN "checkin_quantity" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."event_checkins_items" ADD CONSTRAINT "event_checkins_items_ticket_id_event_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "event"."event_tickets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_checkins_items" ADD CONSTRAINT "event_checkins_items_cart_item_id_event_ticket_cart_items_id_fk" FOREIGN KEY ("cart_item_id") REFERENCES "event"."event_ticket_cart_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_checkins_items" ADD CONSTRAINT "event_checkins_items_checkin_id_event_checkins_id_fk" FOREIGN KEY ("checkin_id") REFERENCES "event"."event_checkins"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_checkins" ADD CONSTRAINT "event_checkins_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_checkins" ADD CONSTRAINT "event_checkins_transaction_id_event_ticket_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "event"."event_ticket_transactions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_checkins" ADD CONSTRAINT "event_checkins_customer_id_users_id_fk" FOREIGN KEY ("customer_id") REFERENCES "user"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_ticket_transactions_checkin_event_id_idx" ON "event"."event_checkins" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "event_ticket_transactions_checkin_transaction_id_idx" ON "event"."event_checkins" USING btree ("transaction_id");--> statement-breakpoint
CREATE INDEX "event_ticket_transactions_checkin_customer_id_idx" ON "event"."event_checkins" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "event_ticket_cart_items_cart_id_ticket_id_idx" ON "event"."event_ticket_cart_items" USING btree ("ticket_id","cart_id");