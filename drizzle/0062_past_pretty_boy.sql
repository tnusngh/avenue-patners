DO $$ BEGIN
  CREATE TYPE "organizer"."payroll_transaction_status" AS ENUM('pending', 'success', 'failed', 'cancelled');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
  CREATE TYPE "organizer"."topup_status" AS ENUM('pending', 'completed', 'failed');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel = 'payroll.create' AND enumtypid = 'organizer.permission_key'::regtype) THEN
    ALTER TYPE "organizer"."permission_key" ADD VALUE 'payroll.create';
  END IF;
END $$;--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel = 'payroll.read' AND enumtypid = 'organizer.permission_key'::regtype) THEN
    ALTER TYPE "organizer"."permission_key" ADD VALUE 'payroll.read';
  END IF;
END $$;--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel = 'payroll.update' AND enumtypid = 'organizer.permission_key'::regtype) THEN
    ALTER TYPE "organizer"."permission_key" ADD VALUE 'payroll.update';
  END IF;
END $$;--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel = 'payroll.delete' AND enumtypid = 'organizer.permission_key'::regtype) THEN
    ALTER TYPE "organizer"."permission_key" ADD VALUE 'payroll.delete';
  END IF;
END $$;--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel = 'payroll.process' AND enumtypid = 'organizer.permission_key'::regtype) THEN
    ALTER TYPE "organizer"."permission_key" ADD VALUE 'payroll.process';
  END IF;
END $$;--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel = 'payroll.reports' AND enumtypid = 'organizer.permission_key'::regtype) THEN
    ALTER TYPE "organizer"."permission_key" ADD VALUE 'payroll.reports';
  END IF;
END $$;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "organizer"."organizer_members_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"organizer_id" uuid NOT NULL,
	"member_id" uuid,
	"event_id" uuid,
	"role_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "organizer"."organizer_topups" (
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
CREATE TABLE IF NOT EXISTS "organizer"."payroll_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizer_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"amount" numeric(10, 2) NOT NULL,
	"currency" text DEFAULT 'USD' NOT NULL,
	"status" "organizer"."payroll_transaction_status" DEFAULT 'pending' NOT NULL,
	"stripe_transfer_id" text,
	"description" text,
	"payment_batch" uuid NOT NULL,
	"payment_period" text,
	"notes" text,
	"error" text,
	"stripe_failure_reason" text,
	"stripe_charges" jsonb,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
DROP INDEX IF EXISTS "organizer"."organizer_members_event_id_idx";--> statement-breakpoint
ALTER TABLE "organizer"."organizer_members" ALTER COLUMN "role_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "organizer"."organizer_members" ADD COLUMN IF NOT EXISTS "first_name" text;--> statement-breakpoint
ALTER TABLE "organizer"."organizer_members" ADD COLUMN IF NOT EXISTS "last_name" text;--> statement-breakpoint
ALTER TABLE "organizer"."organizer_members" ADD COLUMN IF NOT EXISTS "description" text;--> statement-breakpoint
ALTER TABLE "organizer"."organizer_members" ADD COLUMN IF NOT EXISTS "email" text;--> statement-breakpoint
ALTER TABLE "organizer"."organizer_members" ADD COLUMN IF NOT EXISTS "phone" text NOT NULL;--> statement-breakpoint
ALTER TABLE "organizer"."organizer_members" ADD COLUMN IF NOT EXISTS "stripe_account_id" text;--> statement-breakpoint
ALTER TABLE "organizer"."organizer_members" ADD COLUMN IF NOT EXISTS "is_stripe_onboarded" boolean DEFAULT false;--> statement-breakpoint
ALTER TABLE "organizer"."organizer_members" ADD COLUMN IF NOT EXISTS "is_active" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "organizer"."organizer_members" ADD COLUMN IF NOT EXISTS "country" uuid;--> statement-breakpoint
ALTER TABLE "organizer"."organizer_members" ADD COLUMN IF NOT EXISTS "currency" text DEFAULT 'USD';--> statement-breakpoint
ALTER TABLE "organizer"."organizer_members" ADD COLUMN IF NOT EXISTS "total_payout_paid_amount" integer DEFAULT 0;--> statement-breakpoint
ALTER TABLE "organizer"."organizer_members" ADD COLUMN IF NOT EXISTS "is_payroll_enabled" boolean DEFAULT false;--> statement-breakpoint
ALTER TABLE "organizer"."organizer_members" ADD COLUMN IF NOT EXISTS "last_payout_date" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "organizer"."organizer_members" ADD COLUMN IF NOT EXISTS "is_team_member" boolean DEFAULT false;--> statement-breakpoint
ALTER TABLE "organizer"."organizer_members" ADD COLUMN IF NOT EXISTS "is_payroll_member" boolean DEFAULT false;--> statement-breakpoint
ALTER TABLE "organizer"."organizer_members" ADD COLUMN IF NOT EXISTS "deleted_at" timestamp with time zone;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "organizer"."organizer_members_events" ADD CONSTRAINT "organizer_members_events_member_id_organizer_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "organizer"."organizer_members"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "organizer"."organizer_members_events" ADD CONSTRAINT "organizer_members_events_role_id_organizer_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "organizer"."organizer_roles"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "organizer"."organizer_topups" ADD CONSTRAINT "organizer_topups_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "organizer"."organizers"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "organizer"."payroll_transactions" ADD CONSTRAINT "payroll_transactions_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "organizer"."organizers"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "organizer"."payroll_transactions" ADD CONSTRAINT "payroll_transactions_member_id_organizer_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "organizer"."organizer_members"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "organizer_members_events_user_id_idx" ON "organizer"."organizer_members_events" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "organizer_members_events_organizer_id_idx" ON "organizer"."organizer_members_events" USING btree ("organizer_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "organizer_members_events_event_id_idx" ON "organizer"."organizer_members_events" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "organizer_members_events_member_id_idx" ON "organizer"."organizer_members_events" USING btree ("member_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "organizer_topups_organizer_id_idx" ON "organizer"."organizer_topups" USING btree ("organizer_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "organizer_topups_status_idx" ON "organizer"."organizer_topups" USING btree ("status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "organizer_topups_created_at_idx" ON "organizer"."organizer_topups" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payroll_transactions_organizer_id_idx" ON "organizer"."payroll_transactions" USING btree ("organizer_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payroll_transactions_member_id_idx" ON "organizer"."payroll_transactions" USING btree ("member_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payroll_transactions_batch_idx" ON "organizer"."payroll_transactions" USING btree ("payment_batch");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payroll_transactions_status_idx" ON "organizer"."payroll_transactions" USING btree ("status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payroll_transactions_created_at_idx" ON "organizer"."payroll_transactions" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payroll_transactions_payment_period_idx" ON "organizer"."payroll_transactions" USING btree ("payment_period");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payroll_transactions_error_idx" ON "organizer"."payroll_transactions" USING btree ("error");--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "organizer"."organizer_members" ADD CONSTRAINT "organizer_members_country_country_id_fk" FOREIGN KEY ("country") REFERENCES "common"."country"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "organizer"."organizer_members" DROP COLUMN IF EXISTS "event_id";
EXCEPTION
  WHEN undefined_column THEN null;
END $$;