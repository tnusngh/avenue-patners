CREATE TYPE "organizer"."payout_schedule_type" AS ENUM('daily', 'manual');--> statement-breakpoint
ALTER TYPE "organizer"."permission_key" ADD VALUE 'payments.wallet.update' BEFORE 'analytics.create';--> statement-breakpoint
CREATE TABLE "organizer"."organizer_settings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizer_id" uuid NOT NULL,
	"payout_schedule" "organizer"."payout_schedule_type" DEFAULT 'daily' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "event"."events" ADD COLUMN "timezone_abbreviation" text;--> statement-breakpoint
ALTER TABLE "organizer"."organizer_settings" ADD CONSTRAINT "organizer_settings_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "organizer"."organizers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "organizer_settings_organizer_id_idx" ON "organizer"."organizer_settings" USING btree ("organizer_id");