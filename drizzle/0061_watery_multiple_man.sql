DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payroll_transaction_status' AND typnamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'organizer')) THEN
        CREATE TYPE "organizer"."payroll_transaction_status" AS ENUM('pending', 'success', 'failed', 'cancelled');
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumtypid = (SELECT oid FROM pg_type WHERE typname = 'permission_key' AND typnamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'organizer')) AND enumlabel = 'payroll.create') THEN
        ALTER TYPE "organizer"."permission_key" ADD VALUE 'payroll.create';
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumtypid = (SELECT oid FROM pg_type WHERE typname = 'permission_key' AND typnamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'organizer')) AND enumlabel = 'payroll.read') THEN
        ALTER TYPE "organizer"."permission_key" ADD VALUE 'payroll.read';
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumtypid = (SELECT oid FROM pg_type WHERE typname = 'permission_key' AND typnamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'organizer')) AND enumlabel = 'payroll.update') THEN
        ALTER TYPE "organizer"."permission_key" ADD VALUE 'payroll.update';
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumtypid = (SELECT oid FROM pg_type WHERE typname = 'permission_key' AND typnamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'organizer')) AND enumlabel = 'payroll.delete') THEN
        ALTER TYPE "organizer"."permission_key" ADD VALUE 'payroll.delete';
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumtypid = (SELECT oid FROM pg_type WHERE typname = 'permission_key' AND typnamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'organizer')) AND enumlabel = 'payroll.process') THEN
        ALTER TYPE "organizer"."permission_key" ADD VALUE 'payroll.process';
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumtypid = (SELECT oid FROM pg_type WHERE typname = 'permission_key' AND typnamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'organizer')) AND enumlabel = 'payroll.reports') THEN
        ALTER TYPE "organizer"."permission_key" ADD VALUE 'payroll.reports';
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'organizer' AND table_name = 'organizer_members_events') THEN
        CREATE TABLE "organizer"."organizer_members_events" (
            "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
            "user_id" uuid NOT NULL,
            "organizer_id" uuid NOT NULL,
            "member_id" uuid,
            "event_id" uuid,
            "role_id" uuid NOT NULL,
            "created_at" timestamp with time zone DEFAULT now() NOT NULL,
            "updated_at" timestamp with time zone DEFAULT now() NOT NULL
        );
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'organizer' AND table_name = 'payroll_transactions') THEN
        CREATE TABLE "organizer"."payroll_transactions" (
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
    END IF;
END $$;
--> statement-breakpoint
DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'organizer' AND indexname = 'organizer_members_event_id_idx') THEN
        DROP INDEX "organizer"."organizer_members_event_id_idx";
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'organizer' AND table_name = 'organizer_members' AND column_name = 'role_id' AND is_nullable = 'NO') THEN
        ALTER TABLE "organizer"."organizer_members" ALTER COLUMN "role_id" DROP NOT NULL;
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'organizer' AND table_name = 'organizer_members' AND column_name = 'first_name') THEN
        ALTER TABLE "organizer"."organizer_members" ADD COLUMN "first_name" text;
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'organizer' AND table_name = 'organizer_members' AND column_name = 'last_name') THEN
        ALTER TABLE "organizer"."organizer_members" ADD COLUMN "last_name" text;
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'organizer' AND table_name = 'organizer_members' AND column_name = 'description') THEN
        ALTER TABLE "organizer"."organizer_members" ADD COLUMN "description" text;
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'organizer' AND table_name = 'organizer_members' AND column_name = 'email') THEN
        ALTER TABLE "organizer"."organizer_members" ADD COLUMN "email" text;
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'organizer' AND table_name = 'organizer_members' AND column_name = 'phone') THEN
        ALTER TABLE "organizer"."organizer_members" ADD COLUMN "phone" text NOT NULL;
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'organizer' AND table_name = 'organizer_members' AND column_name = 'stripe_account_id') THEN
        ALTER TABLE "organizer"."organizer_members" ADD COLUMN "stripe_account_id" text;
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'organizer' AND table_name = 'organizer_members' AND column_name = 'is_stripe_onboarded') THEN
        ALTER TABLE "organizer"."organizer_members" ADD COLUMN "is_stripe_onboarded" boolean DEFAULT false;
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'organizer' AND table_name = 'organizer_members' AND column_name = 'is_active') THEN
        ALTER TABLE "organizer"."organizer_members" ADD COLUMN "is_active" boolean DEFAULT true NOT NULL;
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'organizer' AND table_name = 'organizer_members' AND column_name = 'country') THEN
        ALTER TABLE "organizer"."organizer_members" ADD COLUMN "country" uuid;
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'organizer' AND table_name = 'organizer_members' AND column_name = 'currency') THEN
        ALTER TABLE "organizer"."organizer_members" ADD COLUMN "currency" text DEFAULT 'USD';
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'organizer' AND table_name = 'organizer_members' AND column_name = 'total_payout_paid_amount') THEN
        ALTER TABLE "organizer"."organizer_members" ADD COLUMN "total_payout_paid_amount" integer DEFAULT 0;
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'organizer' AND table_name = 'organizer_members' AND column_name = 'is_payroll_enabled') THEN
        ALTER TABLE "organizer"."organizer_members" ADD COLUMN "is_payroll_enabled" boolean DEFAULT false;
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'organizer' AND table_name = 'organizer_members' AND column_name = 'last_payout_date') THEN
        ALTER TABLE "organizer"."organizer_members" ADD COLUMN "last_payout_date" timestamp with time zone;
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'organizer' AND table_name = 'organizer_members' AND column_name = 'is_team_member') THEN
        ALTER TABLE "organizer"."organizer_members" ADD COLUMN "is_team_member" boolean DEFAULT false;
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'organizer' AND table_name = 'organizer_members' AND column_name = 'is_payroll_member') THEN
        ALTER TABLE "organizer"."organizer_members" ADD COLUMN "is_payroll_member" boolean DEFAULT false;
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'organizer' AND table_name = 'organizer_members' AND column_name = 'deleted_at') THEN
        ALTER TABLE "organizer"."organizer_members" ADD COLUMN "deleted_at" timestamp with time zone;
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_schema = 'organizer' AND constraint_name = 'organizer_members_events_member_id_organizer_members_id_fk') THEN
        ALTER TABLE "organizer"."organizer_members_events" ADD CONSTRAINT "organizer_members_events_member_id_organizer_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "organizer"."organizer_members"("id") ON DELETE no action ON UPDATE no action;
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_schema = 'organizer' AND constraint_name = 'organizer_members_events_role_id_organizer_roles_id_fk') THEN
        ALTER TABLE "organizer"."organizer_members_events" ADD CONSTRAINT "organizer_members_events_role_id_organizer_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "organizer"."organizer_roles"("id") ON DELETE no action ON UPDATE no action;
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_schema = 'organizer' AND constraint_name = 'payroll_transactions_organizer_id_organizers_id_fk') THEN
        ALTER TABLE "organizer"."payroll_transactions" ADD CONSTRAINT "payroll_transactions_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "organizer"."organizers"("id") ON DELETE no action ON UPDATE no action;
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_schema = 'organizer' AND constraint_name = 'payroll_transactions_member_id_organizer_members_id_fk') THEN
        ALTER TABLE "organizer"."payroll_transactions" ADD CONSTRAINT "payroll_transactions_member_id_organizer_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "organizer"."organizer_members"("id") ON DELETE no action ON UPDATE no action;
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'organizer' AND indexname = 'organizer_members_events_user_id_idx') THEN
        CREATE INDEX "organizer_members_events_user_id_idx" ON "organizer"."organizer_members_events" USING btree ("user_id");
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'organizer' AND indexname = 'organizer_members_events_organizer_id_idx') THEN
        CREATE INDEX "organizer_members_events_organizer_id_idx" ON "organizer"."organizer_members_events" USING btree ("organizer_id");
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'organizer' AND indexname = 'organizer_members_events_event_id_idx') THEN
        CREATE INDEX "organizer_members_events_event_id_idx" ON "organizer"."organizer_members_events" USING btree ("event_id");
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'organizer' AND indexname = 'payroll_transactions_organizer_id_idx') THEN
        CREATE INDEX "payroll_transactions_organizer_id_idx" ON "organizer"."payroll_transactions" USING btree ("organizer_id");
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'organizer' AND indexname = 'payroll_transactions_member_id_idx') THEN
        CREATE INDEX "payroll_transactions_member_id_idx" ON "organizer"."payroll_transactions" USING btree ("member_id");
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'organizer' AND indexname = 'payroll_transactions_batch_idx') THEN
        CREATE INDEX "payroll_transactions_batch_idx" ON "organizer"."payroll_transactions" USING btree ("payment_batch");
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'organizer' AND indexname = 'payroll_transactions_status_idx') THEN
        CREATE INDEX "payroll_transactions_status_idx" ON "organizer"."payroll_transactions" USING btree ("status");
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'organizer' AND indexname = 'payroll_transactions_created_at_idx') THEN
        CREATE INDEX "payroll_transactions_created_at_idx" ON "organizer"."payroll_transactions" USING btree ("created_at");
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_schema = 'organizer' AND constraint_name = 'organizer_members_country_country_id_fk') THEN
        ALTER TABLE "organizer"."organizer_members" ADD CONSTRAINT "organizer_members_country_country_id_fk" FOREIGN KEY ("country") REFERENCES "common"."country"("id") ON DELETE no action ON UPDATE no action;
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'organizer' AND table_name = 'organizer_members' AND column_name = 'event_id') THEN
        ALTER TABLE "organizer"."organizer_members" DROP COLUMN "event_id";
    END IF;
END $$;