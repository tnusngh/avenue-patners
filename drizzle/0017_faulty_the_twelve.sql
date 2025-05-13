CREATE TYPE "event"."event_counter_type" AS ENUM('sale_reference');--> statement-breakpoint
CREATE TABLE "event"."event_counters" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"counter_type" "event"."event_counter_type" NOT NULL,
	"current_value" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" ADD COLUMN "sale_reference" text NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."event_counters" ADD CONSTRAINT "event_counters_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_counters_event_id_idx" ON "event"."event_counters" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "event_counters_counter_type_idx" ON "event"."event_counters" USING btree ("counter_type");