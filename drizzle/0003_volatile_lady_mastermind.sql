ALTER TABLE "event"."events" RENAME COLUMN "event_name" TO "name";--> statement-breakpoint
ALTER TABLE "event"."events" RENAME COLUMN "event_slug" TO "slug";--> statement-breakpoint
ALTER TABLE "event"."events" RENAME COLUMN "event_type" TO "type";--> statement-breakpoint
ALTER TABLE "event"."events" RENAME COLUMN "event_category_id" TO "category_id";--> statement-breakpoint
ALTER TABLE "event"."events" RENAME COLUMN "event_description" TO "description";--> statement-breakpoint
ALTER TABLE "event"."events" RENAME COLUMN "event_flyer" TO "flyer";--> statement-breakpoint
ALTER TABLE "event"."events" DROP CONSTRAINT "events_event_slug_unique";--> statement-breakpoint
ALTER TABLE "event"."events" DROP CONSTRAINT "events_event_category_id_event_category_id_fk";
--> statement-breakpoint
ALTER TABLE "user"."users" ALTER COLUMN "role" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "user"."users" ALTER COLUMN "role" SET DEFAULT 'user'::text;--> statement-breakpoint
DROP TYPE "user"."user_role";--> statement-breakpoint
CREATE TYPE "user"."user_role" AS ENUM('super_admin', 'user');--> statement-breakpoint
ALTER TABLE "user"."users" ALTER COLUMN "role" SET DEFAULT 'user'::"user"."user_role";--> statement-breakpoint
ALTER TABLE "user"."users" ALTER COLUMN "role" SET DATA TYPE "user"."user_role" USING "role"::"user"."user_role";--> statement-breakpoint
DROP INDEX "event"."event_slug_idx";--> statement-breakpoint
DROP INDEX "event"."event_name_idx";--> statement-breakpoint
DROP INDEX "event"."event_category_idx";--> statement-breakpoint
ALTER TABLE "event"."events" ADD CONSTRAINT "events_category_id_event_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "event"."event_category"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "event_slug_idx" ON "event"."events" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "event_name_idx" ON "event"."events" USING btree ("name");--> statement-breakpoint
CREATE INDEX "event_category_idx" ON "event"."events" USING btree ("category_id");--> statement-breakpoint
ALTER TABLE "event"."events" ADD CONSTRAINT "events_slug_unique" UNIQUE("slug");