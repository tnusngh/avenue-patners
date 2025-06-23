ALTER TABLE "organizer"."organizers" ALTER COLUMN "phone" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "organizer"."organizers" ADD CONSTRAINT "organizers_email_unique" UNIQUE("email");