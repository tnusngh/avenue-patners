CREATE TYPE "payments"."payout_type" AS ENUM('instant', 'standard');--> statement-breakpoint
ALTER TABLE "payments"."payouts" ADD COLUMN "type" "payments"."payout_type" NOT NULL;