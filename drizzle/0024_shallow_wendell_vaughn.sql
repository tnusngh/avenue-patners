CREATE SCHEMA "socials";
--> statement-breakpoint
ALTER TABLE "organizer"."organizers" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "user"."saved_events" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "user"."saved_events" SET SCHEMA "event";
--> statement-breakpoint
ALTER TABLE "organizer"."organizers" SET SCHEMA "user";
--> statement-breakpoint
ALTER TABLE "organizer"."socials" SET SCHEMA "socials";
--> statement-breakpoint
ALTER TABLE "socials"."socials" RENAME TO "organizer_socials";--> statement-breakpoint
ALTER TABLE "event"."events" DROP CONSTRAINT "events_organizer_id_organizers_id_fk";
--> statement-breakpoint
ALTER TABLE "socials"."organizer_socials" DROP CONSTRAINT "socials_organizer_id_organizers_id_fk";
--> statement-breakpoint
ALTER TABLE "event"."events" ADD CONSTRAINT "events_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "user"."organizers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "socials"."organizer_socials" ADD CONSTRAINT "organizer_socials_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "user"."organizers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
DROP SCHEMA "organizer";
