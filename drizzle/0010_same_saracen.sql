DROP INDEX "user"."organizers_user_id_idx";--> statement-breakpoint
CREATE UNIQUE INDEX "organizers_user_id_idx" ON "user"."organizers" USING btree ("user_id");