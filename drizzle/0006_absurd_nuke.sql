ALTER TABLE "user"."organizers" ADD COLUMN "total_payout_balance_amount" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "user"."organizers" ADD COLUMN "total_payout_pending_amount" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "user"."organizers" ADD COLUMN "total_payout_paid_amount" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "user"."organizers" ADD COLUMN "total_revenue_amount" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "user"."organizers" ADD COLUMN "total_transaction_amount" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "user"."organizers" ADD COLUMN "total_refund_amount" integer DEFAULT 0 NOT NULL;