ALTER TABLE "event"."event_tickets" RENAME COLUMN "ticket_name" TO "name";--> statement-breakpoint
ALTER TABLE "event"."event_tickets" RENAME COLUMN "ticket_quantity" TO "quantity";--> statement-breakpoint
ALTER TABLE "event"."event_tickets" RENAME COLUMN "ticket_price" TO "price";--> statement-breakpoint
ALTER TABLE "event"."event_tickets" RENAME COLUMN "ticket_start_date" TO "start_date";--> statement-breakpoint
ALTER TABLE "event"."event_tickets" RENAME COLUMN "ticket_end_date" TO "end_date";--> statement-breakpoint
ALTER TABLE "event"."event_tickets" RENAME COLUMN "min_count" TO "min_purchase_power";--> statement-breakpoint
ALTER TABLE "event"."event_tickets" RENAME COLUMN "max_count" TO "max_purchase_power";--> statement-breakpoint
ALTER TABLE "event"."event_tickets" RENAME COLUMN "ticket_description" TO "description";