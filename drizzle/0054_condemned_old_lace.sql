ALTER TABLE "event"."event_promos" ADD COLUMN "stats" jsonb DEFAULT '{"totalRedeemed":0,"totalSales":0,"totalRevenue":0}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."event_promos" DROP COLUMN "total_redeemed";--> statement-breakpoint
ALTER TABLE "event"."event_promos" DROP COLUMN "total_sales";--> statement-breakpoint
ALTER TABLE "event"."event_promos" DROP COLUMN "total_revenue";