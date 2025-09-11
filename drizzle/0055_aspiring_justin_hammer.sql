ALTER TABLE "event"."event_attachments" ALTER COLUMN "type" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."event_attachments" ALTER COLUMN "url" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."event_attachments" ALTER COLUMN "order" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."events_line_up" ALTER COLUMN "performance_order" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."event_tickets" ALTER COLUMN "name" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."event_tickets" ALTER COLUMN "quantity" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."event_tickets" ALTER COLUMN "sold_quantity" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."event_tickets" ALTER COLUMN "price" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."event_tickets" ALTER COLUMN "start_date" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."event_tickets" ALTER COLUMN "end_date" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."event_tickets" ALTER COLUMN "min_purchase_power" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."event_tickets" ALTER COLUMN "max_purchase_power" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."event_tickets" ALTER COLUMN "is_active" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."event_tickets" ALTER COLUMN "order" DROP NOT NULL;