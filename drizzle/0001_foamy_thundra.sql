CREATE TYPE "user"."user_role" AS ENUM('super_admin', 'user');--> statement-breakpoint
ALTER TABLE "user"."users" ADD COLUMN "role" "user"."user_role" DEFAULT 'user' NOT NULL;