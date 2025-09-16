ALTER TABLE "organizer"."organizer_members" RENAME TO "organizer_members_events";--> statement-breakpoint
ALTER TABLE "organizer"."organizer_members_events" DROP CONSTRAINT "organizer_members_role_id_organizer_roles_id_fk";
--> statement-breakpoint
ALTER TABLE "organizer"."organizer_members_events" ADD CONSTRAINT "organizer_members_events_role_id_organizer_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "organizer"."organizer_roles"("id") ON DELETE no action ON UPDATE no action;