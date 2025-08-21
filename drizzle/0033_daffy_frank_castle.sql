CREATE TYPE "organizer"."organizer_customer_type" AS ENUM('imported', 'user');--> statement-breakpoint
ALTER TABLE "organizer"."organizer_customers" ALTER COLUMN "user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "organizer"."organizer_customers" ADD COLUMN "first_name" text;--> statement-breakpoint
ALTER TABLE "organizer"."organizer_customers" ADD COLUMN "last_name" text;--> statement-breakpoint
ALTER TABLE "organizer"."organizer_customers" ADD COLUMN "email" text;--> statement-breakpoint
ALTER TABLE "organizer"."organizer_customers" ADD COLUMN "phone" text;