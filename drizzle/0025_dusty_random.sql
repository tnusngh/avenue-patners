ALTER TABLE "event"."events" ALTER COLUMN "stats" SET DEFAULT '{"totalOrganizerEarnings":0,"totalPlatformEarnings":0,"totalRefundAmount":0,"successRate":0,"totalTicketsSold":0,"totalTicketsAmount":0,"totalCheckedIn":0}'::jsonb;

-- Update existing events to calculate and set totalCheckedIn based on current transaction data
UPDATE "event"."events" 
SET "stats" = jsonb_set(
  COALESCE("stats", '{}'::jsonb),
  '{totalCheckedIn}',
  to_jsonb(
    COALESCE(
      (
        SELECT COALESCE(SUM("checkin_quantity"), 0)
        FROM "event"."event_ticket_transactions" 
        WHERE "event_ticket_transactions"."event_id" = "events"."id"
          AND "event_ticket_transactions"."checkin_status" IN ('complete', 'partial')
      ),
      0
    )
  )
)
WHERE "deleted_at" IS NULL;