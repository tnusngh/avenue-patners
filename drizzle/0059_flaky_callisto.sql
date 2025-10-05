DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payout_schedule_type' AND typnamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'organizer')) THEN
        CREATE TYPE "organizer"."payout_schedule_type" AS ENUM('daily', 'manual');
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 
        FROM pg_enum 
        WHERE enumlabel = 'payments.wallet.update' 
        AND enumtypid = (SELECT oid FROM pg_type WHERE typname = 'permission_key' AND typnamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'organizer'))
    ) THEN
        ALTER TYPE "organizer"."permission_key" ADD VALUE 'payments.wallet.update' BEFORE 'analytics.create';
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 
        FROM information_schema.tables 
        WHERE table_schema = 'organizer' 
        AND table_name = 'organizer_settings'
    ) THEN
        CREATE TABLE "organizer"."organizer_settings" (
            "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
            "organizer_id" uuid NOT NULL,
            "payout_schedule" "organizer"."payout_schedule_type" DEFAULT 'daily' NOT NULL,
            "created_at" timestamp with time zone DEFAULT now() NOT NULL,
            "updated_at" timestamp with time zone DEFAULT now() NOT NULL
        );
    END IF;
END $$;
--> statement-breakpoint
DO $$ 
BEGIN
    IF EXISTS (
        SELECT 1 
        FROM information_schema.tables 
        WHERE table_schema = 'event' 
        AND table_name = 'event_tickets_transactions_qrs'
    ) AND NOT EXISTS (
        SELECT 1 
        FROM information_schema.columns 
        WHERE table_schema = 'event' 
        AND table_name = 'event_tickets_transactions_qrs' 
        AND column_name = 'index'
    ) THEN
        ALTER TABLE "event"."event_tickets_transactions_qrs" ADD COLUMN "index" integer DEFAULT 0 NOT NULL;
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 
        FROM information_schema.table_constraints 
        WHERE constraint_schema = 'organizer' 
        AND table_name = 'organizer_settings' 
        AND constraint_name = 'organizer_settings_organizer_id_organizers_id_fk'
    ) THEN
        ALTER TABLE "organizer"."organizer_settings" ADD CONSTRAINT "organizer_settings_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "organizer"."organizers"("id") ON DELETE no action ON UPDATE no action;
    END IF;
END $$;--> statement-breakpoint
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 
        FROM pg_indexes 
        WHERE schemaname = 'organizer' 
        AND tablename = 'organizer_settings' 
        AND indexname = 'organizer_settings_organizer_id_idx'
    ) THEN
        CREATE INDEX "organizer_settings_organizer_id_idx" ON "organizer"."organizer_settings" USING btree ("organizer_id");
    END IF;
END $$;