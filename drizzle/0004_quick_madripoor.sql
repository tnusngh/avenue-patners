ALTER TABLE "user"."organizers" RENAME COLUMN "organizer_name" TO "name";--> statement-breakpoint
ALTER TABLE "user"."organizers" RENAME COLUMN "organizer_profile_image" TO "profile_image";--> statement-breakpoint
ALTER TABLE "user"."organizers" RENAME COLUMN "organizer_cover_image" TO "cover_image";--> statement-breakpoint
ALTER TABLE "user"."organizers" RENAME COLUMN "organizer_bio" TO "bio";--> statement-breakpoint
ALTER TABLE "user"."organizers" RENAME COLUMN "organizer_email" TO "email";--> statement-breakpoint
ALTER TABLE "user"."organizers" RENAME COLUMN "organizer_phone" TO "phone";--> statement-breakpoint
ALTER TABLE "user"."organizers" RENAME COLUMN "organizer_slug" TO "slug";--> statement-breakpoint
ALTER TABLE "user"."organizers" RENAME COLUMN "organizer_website" TO "website";--> statement-breakpoint
ALTER TABLE "user"."organizers" DROP CONSTRAINT "organizers_organizer_slug_unique";--> statement-breakpoint
DROP INDEX "user"."organizers_slug_idx";--> statement-breakpoint
CREATE UNIQUE INDEX "organizers_slug_idx" ON "user"."organizers" USING btree ("slug");--> statement-breakpoint
ALTER TABLE "user"."organizers" ADD CONSTRAINT "organizers_slug_unique" UNIQUE("slug");