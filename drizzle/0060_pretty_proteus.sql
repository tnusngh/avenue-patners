CREATE TABLE "marketing"."contact_lists_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contact_list_id" uuid NOT NULL,
	"user_id" uuid,
	"organizer_customer_id" uuid,
	"name" text NOT NULL,
	"email" text,
	"phone" text,
	"is_subscribed" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now(),
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "marketing"."contact_lists" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now(),
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "marketing"."contact_lists_items" ADD CONSTRAINT "contact_lists_items_contact_list_id_contact_lists_id_fk" FOREIGN KEY ("contact_list_id") REFERENCES "marketing"."contact_lists"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketing"."contact_lists_items" ADD CONSTRAINT "contact_lists_items_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "user"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketing"."contact_lists_items" ADD CONSTRAINT "contact_lists_items_organizer_customer_id_organizer_customers_id_fk" FOREIGN KEY ("organizer_customer_id") REFERENCES "organizer"."organizer_customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contact_lists_items_contact_list_id_idx" ON "marketing"."contact_lists_items" USING btree ("contact_list_id");--> statement-breakpoint
CREATE INDEX "contact_lists_items_user_id_idx" ON "marketing"."contact_lists_items" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "contact_lists_items_organizer_customer_id_idx" ON "marketing"."contact_lists_items" USING btree ("organizer_customer_id");