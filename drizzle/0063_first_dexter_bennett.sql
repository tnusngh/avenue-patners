CREATE TYPE "organizer"."topup_status" AS ENUM('pending', 'completed', 'failed');--> statement-breakpoint
CREATE TABLE "organizer"."organizer_topups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizer_id" uuid NOT NULL,
	"amount" integer NOT NULL,
	"currency" text DEFAULT 'USD' NOT NULL,
	"stripe_charge_id" text,
	"stripe_transfer_id" text,
	"stripe_payment_method_id" text,
	"status" "organizer"."topup_status" DEFAULT 'pending' NOT NULL,
	"note" text,
	"error_message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "organizer"."organizer_topups" ADD CONSTRAINT "organizer_topups_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "organizer"."organizers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "organizer_topups_organizer_id_idx" ON "organizer"."organizer_topups" USING btree ("organizer_id");--> statement-breakpoint
CREATE INDEX "organizer_topups_status_idx" ON "organizer"."organizer_topups" USING btree ("status");--> statement-breakpoint
CREATE INDEX "organizer_topups_created_at_idx" ON "organizer"."organizer_topups" USING btree ("created_at");