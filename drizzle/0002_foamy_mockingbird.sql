ALTER TABLE "users" RENAME COLUMN "isShowInAttendees" TO "is_show_in_attendees";--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "is_verified" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "phone_number_idx" ON "users" USING btree ("phone_number");--> statement-breakpoint
CREATE INDEX "deleted_at_idx" ON "users" USING btree ("deleted_at");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_phoneNumber_unique" UNIQUE("phone_number");