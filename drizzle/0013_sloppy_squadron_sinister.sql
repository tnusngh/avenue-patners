UPDATE "event"."event_tickets" SET "current_quantity" = "quantity" WHERE "current_quantity" IS NULL;
ALTER TABLE "event"."event_tickets" ALTER COLUMN "current_quantity" SET NOT NULL;