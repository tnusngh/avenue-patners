ALTER TABLE "event"."events" DROP CONSTRAINT "events_category_id_event_category_id_fk";
--> statement-breakpoint
ALTER TABLE "event"."events" ALTER COLUMN "category_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "event"."events" ADD CONSTRAINT "events_category_id_event_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "event"."event_category"("id") ON DELETE no action ON UPDATE no action;