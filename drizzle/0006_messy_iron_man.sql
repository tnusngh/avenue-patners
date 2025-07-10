ALTER TABLE "marketing"."contact_lists_contacts" RENAME COLUMN "name" TO "first_name";--> statement-breakpoint
ALTER TABLE "marketing"."contact_lists_contacts" ADD COLUMN "last_name" text;