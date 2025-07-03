-- Drop all foreign key constraints first to avoid cascade issues
ALTER TABLE "event"."event_members" DROP CONSTRAINT IF EXISTS "event_members_role_id_event_roles_id_fk";
--> statement-breakpoint

-- Disable RLS and drop old tables
ALTER TABLE "event"."event_role_permissions" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "event"."event_roles" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE IF EXISTS "event"."event_role_permissions" CASCADE;--> statement-breakpoint
DROP TABLE IF EXISTS "event"."event_roles" CASCADE;--> statement-breakpoint

-- Create new tables with correct schema
CREATE TABLE "event"."organizer_roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizer_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"is_default" boolean DEFAULT false,
	"state" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint

CREATE TABLE "event"."organizer_role_permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"role_id" uuid NOT NULL,
	"permission_key" text NOT NULL,
	"state" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint

-- Add constraints and indexes
ALTER TABLE "event"."organizer_role_permissions" ADD CONSTRAINT "organizer_role_permissions_role_id_organizer_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "event"."organizer_roles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "organizer_role_permissions_role_id_idx" ON "event"."organizer_role_permissions" USING btree ("role_id");--> statement-breakpoint
CREATE INDEX "organizer_role_permissions_permission_key_idx" ON "event"."organizer_role_permissions" USING btree ("permission_key");--> statement-breakpoint
CREATE INDEX "organizer_roles_organizer_id_idx" ON "event"."organizer_roles" USING btree ("organizer_id");--> statement-breakpoint

-- Clear any orphaned event_members records and add the new foreign key
DELETE FROM "event"."event_members" WHERE "role_id" IS NOT NULL;
--> statement-breakpoint
ALTER TABLE "event"."event_members" ADD CONSTRAINT "event_members_role_id_organizer_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "event"."organizer_roles"("id") ON DELETE no action ON UPDATE no action;