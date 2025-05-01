CREATE SCHEMA "event";
--> statement-breakpoint
CREATE SCHEMA "marketing";
--> statement-breakpoint
CREATE SCHEMA "organizer";
--> statement-breakpoint
CREATE SCHEMA "user";
--> statement-breakpoint
ALTER TYPE "public"."event_type" SET SCHEMA "event";--> statement-breakpoint
ALTER TABLE "event_members" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "event_role_permissions" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "event_roles" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "events" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "organizers" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "sessions" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "socials" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "users" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "subscriptions" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "public"."event_members" SET SCHEMA "event";
--> statement-breakpoint
ALTER TABLE "public"."event_role_permissions" SET SCHEMA "event";
--> statement-breakpoint
ALTER TABLE "public"."event_roles" SET SCHEMA "event";
--> statement-breakpoint
ALTER TABLE "public"."tickets" SET SCHEMA "event";
--> statement-breakpoint
ALTER TABLE "public"."events" SET SCHEMA "event";
--> statement-breakpoint
ALTER TABLE "public"."organizers" SET SCHEMA "organizer";
--> statement-breakpoint
ALTER TABLE "public"."saved" SET SCHEMA "user";
--> statement-breakpoint
ALTER TABLE "public"."sessions" SET SCHEMA "user";
--> statement-breakpoint
ALTER TABLE "public"."socials" SET SCHEMA "organizer";
--> statement-breakpoint
ALTER TABLE "public"."users" SET SCHEMA "user";
--> statement-breakpoint
ALTER TABLE "public"."subscriptions" SET SCHEMA "marketing";
--> statement-breakpoint
ALTER TABLE "event"."tickets" RENAME TO "event_tickets";--> statement-breakpoint
ALTER TABLE "user"."saved" RENAME TO "saved_events";--> statement-breakpoint
ALTER TABLE "events_line_up" DROP CONSTRAINT "events_line_up_event_id_events_id_fk";
--> statement-breakpoint
ALTER TABLE "user"."saved_events" DROP CONSTRAINT "saved_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "user"."saved_events" DROP CONSTRAINT "saved_event_id_events_id_fk";
--> statement-breakpoint
ALTER TABLE "event"."event_tickets" DROP CONSTRAINT "tickets_event_id_events_id_fk";
--> statement-breakpoint
ALTER TABLE "event"."event_tickets" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "events_line_up" ADD CONSTRAINT "events_line_up_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user"."saved_events" ADD CONSTRAINT "saved_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "user"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user"."saved_events" ADD CONSTRAINT "saved_events_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_tickets" ADD CONSTRAINT "event_tickets_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE no action ON UPDATE no action;