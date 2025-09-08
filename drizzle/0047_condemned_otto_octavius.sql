-- Set default value for organizer stats column to include totalTicketsSold
ALTER TABLE "organizer"."organizers" ALTER COLUMN "stats" SET DEFAULT '{"totalPayoutBalanceAmount":0,"totalPayoutPendingAmount":0,"totalPayoutPaidAmount":0,"totalRevenueAmount":0,"totalSaleAmount":0,"totalRefundAmount":0,"totalTicketsSold":0}'::jsonb;
