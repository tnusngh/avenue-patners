DROP INDEX "event_slug_idx";--> statement-breakpoint
CREATE UNIQUE INDEX "event_slug_idx" ON "events" USING btree ("event_slug");--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_event_slug_unique" UNIQUE("event_slug");