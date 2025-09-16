CREATE TABLE "organizer"."organizer_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"organizer_id" uuid NOT NULL,
	"role_id" uuid NOT NULL,
	"name" text,
	"description" text,
	"email" text,
	"phone" text NOT NULL,
	"stripe_account_id" text,
	"is_stripe_onboarded" boolean DEFAULT false,
	"is_active" boolean DEFAULT true NOT NULL,
	"country" uuid,
	"currency" text DEFAULT 'USD',
	"stats" jsonb DEFAULT '{"totalPayoutPaidAmount":0}'::jsonb NOT NULL,
	"last_payout_date" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
DROP INDEX "organizer"."organizer_members_user_id_idx";--> statement-breakpoint
DROP INDEX "organizer"."organizer_members_organizer_id_idx";--> statement-breakpoint
DROP INDEX "organizer"."organizer_members_event_id_idx";--> statement-breakpoint
ALTER TABLE "organizer"."organizer_members" ADD CONSTRAINT "organizer_members_role_id_organizer_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "organizer"."organizer_roles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizer"."organizer_members" ADD CONSTRAINT "organizer_members_country_country_id_fk" FOREIGN KEY ("country") REFERENCES "common"."country"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "organizer_members_user_id_idx" ON "organizer"."organizer_members" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "organizer_members_organizer_id_idx" ON "organizer"."organizer_members" USING btree ("organizer_id");--> statement-breakpoint
CREATE INDEX "organizer_members_events_user_id_idx" ON "organizer"."organizer_members_events" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "organizer_members_events_organizer_id_idx" ON "organizer"."organizer_members_events" USING btree ("organizer_id");--> statement-breakpoint
CREATE INDEX "organizer_members_events_event_id_idx" ON "organizer"."organizer_members_events" USING btree ("event_id");