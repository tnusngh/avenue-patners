ALTER TABLE "event"."event_ticket_cart_items" ALTER COLUMN "name" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_cart_items" ALTER COLUMN "name" SET NOT NULL;