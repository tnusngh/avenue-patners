UPDATE "event"."event_ticket_transactions" SET "refund_amount" = 0 WHERE "refund_amount" IS NULL;
ALTER TABLE "event"."event_ticket_transactions" ALTER COLUMN "refund_amount" SET DEFAULT 0;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" ALTER COLUMN "refund_amount" SET NOT NULL;