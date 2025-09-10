ALTER TABLE "event"."events" ALTER COLUMN "name" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."events" ALTER COLUMN "type" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."events" ALTER COLUMN "timezone" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."events" ALTER COLUMN "start_date" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."events" ALTER COLUMN "end_date" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."events" ALTER COLUMN "open_time" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."events" ALTER COLUMN "flyer" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."events" ALTER COLUMN "currency" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."events" ALTER COLUMN "country" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."events" ALTER COLUMN "is_show_attendee" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."events" ALTER COLUMN "is_public" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."events" ALTER COLUMN "is_active" DROP NOT NULL;