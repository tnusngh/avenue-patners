CREATE SCHEMA "common";
--> statement-breakpoint
CREATE TABLE "common"."country" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"code" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE UNIQUE INDEX "unique_name" ON "common"."country" USING btree ("name");--> statement-breakpoint
CREATE UNIQUE INDEX "unique_code" ON "common"."country" USING btree ("code");