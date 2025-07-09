CREATE TYPE "marketing"."campaign_type" AS ENUM('email', 'sms');--> statement-breakpoint
ALTER TABLE "marketing"."campaign" ADD COLUMN "type" "marketing"."campaign_type" NOT NULL;