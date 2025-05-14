-- Add a new column with UUID type
ALTER TABLE "event"."events" ADD COLUMN "country_new" uuid;--> statement-breakpoint

-- Copy and convert data from the existing country column to the new column
-- Assuming the existing country column contains values that correspond to country.id values
UPDATE "event"."events" e
SET "country_new" = c.id
FROM "common"."country" c
WHERE e.country::text = c.code;--> statement-breakpoint

-- Handle NULL values by setting a default country
-- Get a default country ID to use for NULL values (e.g. first country in the table)
UPDATE "event"."events" e
SET "country_new" = (SELECT id FROM "common"."country" LIMIT 1)
WHERE e.country IS NULL OR e.country_new IS NULL;--> statement-breakpoint

-- Drop the original column
ALTER TABLE "event"."events" DROP COLUMN "country";--> statement-breakpoint

-- Rename the new column to the original name
ALTER TABLE "event"."events" RENAME COLUMN "country_new" TO "country";--> statement-breakpoint

-- Add NOT NULL constraint only after handling NULL values
ALTER TABLE "event"."events" ALTER COLUMN "country" SET NOT NULL;--> statement-breakpoint

-- Add the foreign key constraint
ALTER TABLE "event"."events" ADD CONSTRAINT "events_country_country_id_fk" FOREIGN KEY ("country") REFERENCES "common"."country"("id") ON DELETE no action ON UPDATE no action;