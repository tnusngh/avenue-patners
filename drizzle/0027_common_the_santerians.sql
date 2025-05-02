ALTER TABLE "event"."events_line_up" ADD COLUMN "created_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."events_line_up" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."events_line_up" ADD COLUMN "deleted_at" timestamp with time zone;