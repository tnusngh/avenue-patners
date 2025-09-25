DO $$ BEGIN
    CREATE TYPE "organizer"."payroll_transaction_status" AS ENUM('pending', 'success', 'failed', 'cancelled');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
    ALTER TYPE "organizer"."permission_key" ADD VALUE 'payroll.create';
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
    ALTER TYPE "organizer"."permission_key" ADD VALUE 'payroll.read';
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
    ALTER TYPE "organizer"."permission_key" ADD VALUE 'payroll.update';
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
    ALTER TYPE "organizer"."permission_key" ADD VALUE 'payroll.delete';
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
    ALTER TYPE "organizer"."permission_key" ADD VALUE 'payroll.process';
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
    ALTER TYPE "organizer"."permission_key" ADD VALUE 'payroll.reports';
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "organizer"."organizer_members_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"organizer_id" uuid NOT NULL,
	"event_id" uuid,
	"role_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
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
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
DROP INDEX IF EXISTS "organizer"."organizer_members_event_id_idx";--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "organizer"."organizer_members" ADD COLUMN "name" text;
EXCEPTION
    WHEN duplicate_column THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "organizer"."organizer_members" ADD COLUMN "description" text;
EXCEPTION
    WHEN duplicate_column THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "organizer"."organizer_members" ADD COLUMN "email" text;
EXCEPTION
    WHEN duplicate_column THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "organizer"."organizer_members" ADD COLUMN "phone" text NOT NULL;
EXCEPTION
    WHEN duplicate_column THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "organizer"."organizer_members" ADD COLUMN "stripe_account_id" text;
EXCEPTION
    WHEN duplicate_column THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "organizer"."organizer_members" ADD COLUMN "is_stripe_onboarded" boolean DEFAULT false;
EXCEPTION
    WHEN duplicate_column THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "organizer"."organizer_members" ADD COLUMN "is_active" boolean DEFAULT true NOT NULL;
EXCEPTION
    WHEN duplicate_column THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "organizer"."organizer_members" ADD COLUMN "country" uuid;
EXCEPTION
    WHEN duplicate_column THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "organizer"."organizer_members" ADD COLUMN "currency" text DEFAULT 'USD';
EXCEPTION
    WHEN duplicate_column THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "organizer"."organizer_members" ADD COLUMN "stats" jsonb DEFAULT '{"totalPayoutPaidAmount":0,"payrollType":"custom","isPayrollEnabled":true}'::jsonb NOT NULL;
EXCEPTION
    WHEN duplicate_column THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "organizer"."organizer_members" ADD COLUMN "last_payout_date" timestamp with time zone;
EXCEPTION
    WHEN duplicate_column THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "organizer"."organizer_members" ADD COLUMN "deleted_at" timestamp with time zone;
EXCEPTION
    WHEN duplicate_column THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "organizer"."organizer_members_events" ADD CONSTRAINT "organizer_members_events_role_id_organizer_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "organizer"."organizer_roles"("id") ON DELETE no action ON UPDATE no action;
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
DO $$ BEGIN
    CREATE INDEX "organizer_members_events_user_id_idx" ON "organizer"."organizer_members_events" USING btree ("user_id");
EXCEPTION
    WHEN duplicate_table THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
    CREATE INDEX "organizer_members_events_organizer_id_idx" ON "organizer"."organizer_members_events" USING btree ("organizer_id");
EXCEPTION
    WHEN duplicate_table THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
    CREATE INDEX "organizer_members_events_event_id_idx" ON "organizer"."organizer_members_events" USING btree ("event_id");
EXCEPTION
    WHEN duplicate_table THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
    CREATE INDEX "payroll_transactions_organizer_id_idx" ON "organizer"."payroll_transactions" USING btree ("organizer_id");
EXCEPTION
    WHEN duplicate_table THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
    CREATE INDEX "payroll_transactions_member_id_idx" ON "organizer"."payroll_transactions" USING btree ("member_id");
EXCEPTION
    WHEN duplicate_table THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
    CREATE INDEX "payroll_transactions_batch_idx" ON "organizer"."payroll_transactions" USING btree ("payment_batch");
EXCEPTION
    WHEN duplicate_table THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
    CREATE INDEX "payroll_transactions_status_idx" ON "organizer"."payroll_transactions" USING btree ("status");
EXCEPTION
    WHEN duplicate_table THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
    CREATE INDEX "payroll_transactions_created_at_idx" ON "organizer"."payroll_transactions" USING btree ("created_at");
EXCEPTION
    WHEN duplicate_table THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "organizer"."organizer_members" ADD CONSTRAINT "organizer_members_country_country_id_fk" FOREIGN KEY ("country") REFERENCES "common"."country"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "organizer"."organizer_members" DROP COLUMN "event_id";
EXCEPTION
    WHEN undefined_column THEN null;
END $$;