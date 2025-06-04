CREATE TABLE "organizer"."organizer_customers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"organizer_id" uuid NOT NULL,
	"is_restricted" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "organizer"."organizer_customers" ADD CONSTRAINT "organizer_customers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "user"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizer"."organizer_customers" ADD CONSTRAINT "organizer_customers_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "organizer"."organizers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "organizer_customers_customer_id_idx" ON "organizer"."organizer_customers" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "organizer_customers_organizer_id_idx" ON "organizer"."organizer_customers" USING btree ("organizer_id");--> statement-breakpoint
CREATE UNIQUE INDEX "organizer_customers_organizer_customer_unique_idx" ON "organizer"."organizer_customers" USING btree ("organizer_id","user_id");