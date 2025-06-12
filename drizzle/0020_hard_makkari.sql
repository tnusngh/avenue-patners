ALTER TABLE "organizer"."organizers" ADD COLUMN "analytics" jsonb DEFAULT '{"totalPayoutBalanceAmount":0,"totalPayoutPendingAmount":0,"totalPayoutPaidAmount":0,"totalRevenueAmount":0,"totalSaleAmount":0,"totalRefundAmount":0}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "organizer"."organizers" DROP COLUMN IF EXISTS "total_payout_balance_amount";--> statement-breakpoint
ALTER TABLE "organizer"."organizers" DROP COLUMN IF EXISTS "total_payout_pending_amount";--> statement-breakpoint
ALTER TABLE "organizer"."organizers" DROP COLUMN IF EXISTS "total_payout_paid_amount";--> statement-breakpoint
ALTER TABLE "organizer"."organizers" DROP COLUMN IF EXISTS "total_revenue_amount";--> statement-breakpoint
ALTER TABLE "organizer"."organizers" DROP COLUMN IF EXISTS "total_transaction_amount";--> statement-breakpoint
ALTER TABLE "organizer"."organizers" DROP COLUMN IF EXISTS "total_refund_amount";