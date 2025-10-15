ALTER TABLE "event"."events" ADD COLUMN "location" geometry(point);--> statement-breakpoint
CREATE INDEX "event_location_idx" ON "event"."events" USING gist ("location");--> statement-breakpoint
-- Migrate existing latitude and longitude data to the new location column
UPDATE "event"."events" 
SET "location" = ST_SetSRID(ST_MakePoint(CAST("longitude" AS DOUBLE PRECISION), CAST("latitude" AS DOUBLE PRECISION)), 4326)
WHERE "latitude" IS NOT NULL 
  AND "longitude" IS NOT NULL 
  AND "latitude" != '' 
  AND "longitude" != ''
  AND "latitude" ~ '^-?[0-9]+\.?[0-9]*$'
  AND "longitude" ~ '^-?[0-9]+\.?[0-9]*$';