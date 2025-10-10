DO $$ BEGIN
  CREATE TYPE "payments"."payout_type" AS ENUM('instant', 'standard');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
ALTER TABLE "event"."event_tickets" ADD COLUMN IF NOT EXISTS "is_public" boolean DEFAULT true;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "payments"."payouts" ADD COLUMN "payout_type" "payments"."payout_type" NOT NULL;
EXCEPTION
  WHEN duplicate_column THEN null;
END $$;