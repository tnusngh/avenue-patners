ALTER TABLE "user"."users" ALTER COLUMN "role" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "user"."users" ALTER COLUMN "role" SET DEFAULT 'USER'::text;--> statement-breakpoint
DROP TYPE "user"."user_role";--> statement-breakpoint
CREATE TYPE "user"."user_role" AS ENUM('super_admin', 'user');--> statement-breakpoint
ALTER TABLE "user"."users" ALTER COLUMN "role" SET DEFAULT 'user'::"user"."user_role";--> statement-breakpoint
ALTER TABLE "user"."users" ALTER COLUMN "role" SET DATA TYPE "user"."user_role" USING "role"::"user"."user_role";