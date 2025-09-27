ALTER TABLE "organizer"."organizer_members" RENAME COLUMN "name" TO "first_name";--> statement-breakpoint
ALTER TABLE "organizer"."organizer_members" ADD COLUMN "last_name" text;