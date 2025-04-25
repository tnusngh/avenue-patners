ALTER TABLE "organizers" ALTER COLUMN "stripe_account_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "organizers" ALTER COLUMN "organizer_email" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "organizers" ALTER COLUMN "organizer_phone" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "organizers" ALTER COLUMN "organizer_slug" SET NOT NULL;--> statement-breakpoint
CREATE INDEX "organizers_id_idx" ON "organizers" USING btree ("id");--> statement-breakpoint
CREATE INDEX "organizers_user_id_idx" ON "organizers" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "organizers_slug_idx" ON "organizers" USING btree ("organizer_slug");--> statement-breakpoint
ALTER TABLE "organizers" ADD CONSTRAINT "organizers_organizer_slug_unique" UNIQUE("organizer_slug");