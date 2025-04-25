ALTER TABLE "events" RENAME COLUMN "last_updated_at" TO "updated_at";--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "deleted_at" timestamp with time zone;