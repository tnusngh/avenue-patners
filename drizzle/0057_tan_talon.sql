-- Create enum if it doesn't exist
DO $$ BEGIN
    CREATE TYPE "payments"."payout_type" AS ENUM('instant', 'standard');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint

-- Create table if it doesn't exist
DO $$ BEGIN
    CREATE TABLE "event"."event_tickets_transactions_qrs" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "transaction_id" uuid NOT NULL,
        "ticket_id" uuid NOT NULL,
        "cart_item_id" uuid NOT NULL,
        "ticket_quantity" integer NOT NULL,
        "is_checked_in" boolean DEFAULT false NOT NULL,
        "is_allowed_to_checkin" boolean DEFAULT true NOT NULL,
        "checked_in_by" uuid,
        "index" integer DEFAULT 0 NOT NULL,
        "created_at" timestamp with time zone DEFAULT now() NOT NULL,
        "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
        "deleted_at" timestamp with time zone
    );
EXCEPTION
    WHEN duplicate_table THEN null;
END $$;--> statement-breakpoint

-- Add column if it doesn't exist
DO $$ BEGIN
    ALTER TABLE "event"."event_checkins_items" ADD COLUMN "qr_id" uuid;
EXCEPTION
    WHEN duplicate_column THEN null;
END $$;--> statement-breakpoint

-- Add column if it doesn't exist
DO $$ BEGIN
    ALTER TABLE "event"."event_checkins" ADD COLUMN "qr_id" uuid;
EXCEPTION
    WHEN duplicate_column THEN null;
END $$;--> statement-breakpoint

-- Add column if it doesn't exist
DO $$ BEGIN
    ALTER TABLE "organizer"."organizers" ADD COLUMN "platform_fee_percentage" integer DEFAULT 9 NOT NULL;
EXCEPTION
    WHEN duplicate_column THEN null;
END $$;--> statement-breakpoint

-- Add column if it doesn't exist
DO $$ BEGIN
    ALTER TABLE "organizer"."organizers" ADD COLUMN "platform_fee_per_ticket" integer DEFAULT 89 NOT NULL;
EXCEPTION
    WHEN duplicate_column THEN null;
END $$;--> statement-breakpoint

-- Add column if it doesn't exist
DO $$ BEGIN
    ALTER TABLE "payments"."payouts" ADD COLUMN "payout_type" "payments"."payout_type" NOT NULL;
EXCEPTION
    WHEN duplicate_column THEN null;
END $$;--> statement-breakpoint

-- Add foreign key constraint if it doesn't exist
DO $$ BEGIN
    ALTER TABLE "event"."event_tickets_transactions_qrs" ADD CONSTRAINT "event_tickets_transactions_qrs_transaction_id_event_ticket_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "event"."event_ticket_transactions"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint

-- Add foreign key constraint if it doesn't exist
DO $$ BEGIN
    ALTER TABLE "event"."event_tickets_transactions_qrs" ADD CONSTRAINT "event_tickets_transactions_qrs_ticket_id_event_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "event"."event_tickets"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint

-- Add foreign key constraint if it doesn't exist
DO $$ BEGIN
    ALTER TABLE "event"."event_tickets_transactions_qrs" ADD CONSTRAINT "event_tickets_transactions_qrs_cart_item_id_event_ticket_cart_items_id_fk" FOREIGN KEY ("cart_item_id") REFERENCES "event"."event_ticket_cart_items"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint

-- Add foreign key constraint if it doesn't exist
DO $$ BEGIN
    ALTER TABLE "event"."event_tickets_transactions_qrs" ADD CONSTRAINT "event_tickets_transactions_qrs_checked_in_by_users_id_fk" FOREIGN KEY ("checked_in_by") REFERENCES "user"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint

-- Create index if it doesn't exist
DO $$ BEGIN
    CREATE INDEX "event_tickets_transactions_qrs_transaction_id_idx" ON "event"."event_tickets_transactions_qrs" USING btree ("transaction_id");
EXCEPTION
    WHEN duplicate_table THEN null;
END $$;--> statement-breakpoint

-- Create index if it doesn't exist
DO $$ BEGIN
    CREATE INDEX "event_tickets_transactions_qrs_ticket_id_idx" ON "event"."event_tickets_transactions_qrs" USING btree ("ticket_id");
EXCEPTION
    WHEN duplicate_table THEN null;
END $$;--> statement-breakpoint

-- Create index if it doesn't exist
DO $$ BEGIN
    CREATE INDEX "event_tickets_transactions_qrs_cart_item_id_idx" ON "event"."event_tickets_transactions_qrs" USING btree ("cart_item_id");
EXCEPTION
    WHEN duplicate_table THEN null;
END $$;--> statement-breakpoint

-- Create index if it doesn't exist
DO $$ BEGIN
    CREATE INDEX "event_tickets_transactions_qrs_checked_in_by_idx" ON "event"."event_tickets_transactions_qrs" USING btree ("checked_in_by");
EXCEPTION
    WHEN duplicate_table THEN null;
END $$;--> statement-breakpoint

-- Create index if it doesn't exist
DO $$ BEGIN
    CREATE INDEX "event_tickets_transactions_qrs_is_checked_in_idx" ON "event"."event_tickets_transactions_qrs" USING btree ("is_checked_in");
EXCEPTION
    WHEN duplicate_table THEN null;
END $$;--> statement-breakpoint

-- Add foreign key constraint if it doesn't exist
DO $$ BEGIN
    ALTER TABLE "event"."event_checkins_items" ADD CONSTRAINT "event_checkins_items_qr_id_event_tickets_transactions_qrs_id_fk" FOREIGN KEY ("qr_id") REFERENCES "event"."event_tickets_transactions_qrs"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint

-- Add foreign key constraint if it doesn't exist
DO $$ BEGIN
    ALTER TABLE "event"."event_checkins" ADD CONSTRAINT "event_checkins_qr_id_event_tickets_transactions_qrs_id_fk" FOREIGN KEY ("qr_id") REFERENCES "event"."event_tickets_transactions_qrs"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint