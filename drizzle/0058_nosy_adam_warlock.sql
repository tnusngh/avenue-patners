CREATE TABLE "common"."permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"label" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "permissions_key_unique" UNIQUE("key")
);
--> statement-breakpoint
ALTER TABLE "permissions" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "permissions" CASCADE;--> statement-breakpoint
ALTER TABLE "event"."event_members" DROP CONSTRAINT "event_members_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "event"."event_members" DROP CONSTRAINT "event_members_event_id_events_id_fk";
--> statement-breakpoint
ALTER TABLE "event"."event_role_permissions" DROP CONSTRAINT "event_role_permissions_event_role_id_event_roles_id_fk";
--> statement-breakpoint
-- ALTER TABLE "event"."event_role_permissions" DROP CONSTRAINT "event_role_permissions_permission_id_permissions_id_fk";
--> statement-breakpoint
ALTER TABLE "event"."event_roles" DROP CONSTRAINT "event_roles_event_id_events_id_fk";
--> statement-breakpoint
ALTER TABLE "event"."event_members" ALTER COLUMN "event_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."event_members" ADD COLUMN "organizer_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."event_members" ADD COLUMN "is_active" boolean DEFAULT true;--> statement-breakpoint
ALTER TABLE "event"."event_role_permissions" ADD COLUMN "role_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."event_role_permissions" ADD COLUMN "permission_key" text NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."event_roles" ADD COLUMN "organizer_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."event_roles" ADD COLUMN "name" text NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."event_roles" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "event"."event_roles" ADD COLUMN "is_default" boolean DEFAULT false;--> statement-breakpoint
CREATE INDEX "permissions_key_idx" ON "common"."permissions" USING btree ("key");--> statement-breakpoint
ALTER TABLE "event"."event_role_permissions" ADD CONSTRAINT "event_role_permissions_role_id_event_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "event"."event_roles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_members_user_id_idx" ON "event"."event_members" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "event_members_organizer_id_idx" ON "event"."event_members" USING btree ("organizer_id");--> statement-breakpoint
CREATE INDEX "event_members_event_id_idx" ON "event"."event_members" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "event_role_permissions_role_id_idx" ON "event"."event_role_permissions" USING btree ("role_id");--> statement-breakpoint
CREATE INDEX "event_role_permissions_permission_key_idx" ON "event"."event_role_permissions" USING btree ("permission_key");--> statement-breakpoint
CREATE INDEX "event_roles_organizer_id_idx" ON "event"."event_roles" USING btree ("organizer_id");--> statement-breakpoint
ALTER TABLE "event"."event_role_permissions" DROP COLUMN "event_role_id";--> statement-breakpoint
-- ALTER TABLE "event"."event_role_permissions" DROP COLUMN "permission_id";--> statement-breakpoint
ALTER TABLE "event"."event_roles" DROP COLUMN "event_id";--> statement-breakpoint
ALTER TABLE "event"."event_roles" DROP COLUMN "role_name";