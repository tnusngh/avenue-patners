ALTER TABLE "event_members" RENAME COLUMN "event_role_id" TO "role_id";--> statement-breakpoint
ALTER TABLE "event_roles" RENAME COLUMN "name" TO "role_name";--> statement-breakpoint
ALTER TABLE "events" RENAME COLUMN "isLive" TO "is_live";--> statement-breakpoint
ALTER TABLE "events" RENAME COLUMN "isShowAttendee" TO "is_show_attendee";--> statement-breakpoint
ALTER TABLE "events" RENAME COLUMN "isPublic" TO "is_public";--> statement-breakpoint
ALTER TABLE "events" RENAME COLUMN "isActive" TO "is_active";--> statement-breakpoint
ALTER TABLE "tickets" RENAME COLUMN "isActive" TO "is_active";--> statement-breakpoint
ALTER TABLE "event_members" DROP CONSTRAINT "event_members_event_role_id_event_roles_id_fk";
--> statement-breakpoint
ALTER TABLE "organizers" ALTER COLUMN "organizer_email" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "organizers" ALTER COLUMN "organizer_phone" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "event_members" ADD CONSTRAINT "event_members_role_id_event_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."event_roles"("id") ON DELETE no action ON UPDATE no action;