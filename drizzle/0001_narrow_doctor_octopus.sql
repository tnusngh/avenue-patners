CREATE TABLE "event"."event_category" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	"deletedAt" timestamp,
	CONSTRAINT "event_category_title_unique" UNIQUE("title")
);
--> statement-breakpoint
CREATE UNIQUE INDEX "event_category_title_idx" ON "event"."event_category" USING btree ("title");