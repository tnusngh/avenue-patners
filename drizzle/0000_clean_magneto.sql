CREATE SCHEMA "common";
--> statement-breakpoint
CREATE SCHEMA "event";
--> statement-breakpoint
CREATE SCHEMA "marketing";
--> statement-breakpoint
CREATE SCHEMA "payments";
--> statement-breakpoint
CREATE SCHEMA "socials";
--> statement-breakpoint
CREATE SCHEMA "user";
--> statement-breakpoint
CREATE TYPE "event"."attachment_type" AS ENUM('image', 'video', 'audio', 'document');--> statement-breakpoint
CREATE TYPE "event"."event_counter_type" AS ENUM('sale_reference');--> statement-breakpoint
CREATE TYPE "event"."transaction_status" AS ENUM('completed', 'refunded', 'partially_refunded');--> statement-breakpoint
CREATE TYPE "event"."event_type" AS ENUM('ticketed', 'rsvp');--> statement-breakpoint
CREATE TYPE "payments"."event_ticket_intent_status" AS ENUM('pending', 'succeeded', 'failed', 'refunded');--> statement-breakpoint
CREATE TABLE "common"."country" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"code" text NOT NULL,
	"nationality" text NOT NULL,
	"currency" text NOT NULL,
	"phone_code" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "event"."event_attachments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"attachment_type" "event"."attachment_type" NOT NULL,
	"attachment_url" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "event"."event_category" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	"deletedAt" timestamp,
	CONSTRAINT "event_category_title_unique" UNIQUE("title")
);
--> statement-breakpoint
CREATE TABLE "event"."event_counters" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"counter_type" "event"."event_counter_type" NOT NULL,
	"current_value" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event"."events_line_up" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"artist_name" text NOT NULL,
	"artist_social" text NOT NULL,
	"artist_flyer" text NOT NULL,
	"performance_order" numeric NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "event"."event_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"role_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event"."event_role_permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_role_id" uuid NOT NULL,
	"permission_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event"."event_roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"role_name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event"."event_ticket_cart_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cart_id" uuid NOT NULL,
	"ticket_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	"price" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event"."event_ticket_cart" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"customer_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"organizer_id" uuid NOT NULL,
	"total_amount" integer NOT NULL,
	"currency" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "event"."event_ticket_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"cart_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"organizer_id" uuid NOT NULL,
	"intent_id" uuid NOT NULL,
	"stripe_charge_id" text NOT NULL,
	"sale_reference" text NOT NULL,
	"receipt_url" text,
	"transaction_amount" integer NOT NULL,
	"platform_fee" integer NOT NULL,
	"organizer_share" integer NOT NULL,
	"net_transaction_amount" integer NOT NULL,
	"stripe_fee" integer NOT NULL,
	"currency" text NOT NULL,
	"status" "event"."transaction_status" DEFAULT 'completed' NOT NULL,
	"refund_amount" integer,
	"refund_reason" text,
	"refunded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "event"."event_tickets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"name" text NOT NULL,
	"quantity" integer NOT NULL,
	"current_quantity" integer NOT NULL,
	"price" integer NOT NULL,
	"start_date" timestamp with time zone NOT NULL,
	"end_date" timestamp with time zone NOT NULL,
	"min_purchase_power" integer NOT NULL,
	"max_purchase_power" integer NOT NULL,
	"description" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "event"."events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"serial_number" serial NOT NULL,
	"organizer_id" uuid NOT NULL,
	"event_name" text NOT NULL,
	"event_slug" text NOT NULL,
	"event_type" "event"."event_type" NOT NULL,
	"timezone" text NOT NULL,
	"start_date" timestamp with time zone NOT NULL,
	"end_date" timestamp with time zone NOT NULL,
	"open_time" text NOT NULL,
	"event_category_id" uuid NOT NULL,
	"venue_name" text NOT NULL,
	"venue_address" text NOT NULL,
	"event_description" text,
	"event_flyer" text NOT NULL,
	"refund_policy" text NOT NULL,
	"currency" text NOT NULL,
	"country" uuid NOT NULL,
	"is_live" boolean DEFAULT false NOT NULL,
	"is_show_attendee" boolean DEFAULT true NOT NULL,
	"is_public" boolean DEFAULT true NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "events_event_slug_unique" UNIQUE("event_slug")
);
--> statement-breakpoint
CREATE TABLE "payments"."event_ticket_intent" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"customer_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"cart_id" uuid NOT NULL,
	"organizer_id" uuid NOT NULL,
	"stripe_intent_id" text NOT NULL,
	"stripe_customer_id" text NOT NULL,
	"amount" integer NOT NULL,
	"currency" text NOT NULL,
	"status" "payments"."event_ticket_intent_status" DEFAULT 'pending' NOT NULL,
	"failure_reason" text,
	"succeeded_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "user"."organizers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"organizer_name" text NOT NULL,
	"stripe_account_id" text NOT NULL,
	"organizer_profile_image" text,
	"organizer_cover_image" text,
	"organizer_bio" text,
	"organizer_email" text NOT NULL,
	"organizer_phone" text,
	"organizer_slug" text NOT NULL,
	"organizer_website" text,
	"is_stripe_onboarded" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organizers_organizer_slug_unique" UNIQUE("organizer_slug")
);
--> statement-breakpoint
CREATE TABLE "permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user"."sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"refresh_token" text NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"expires_at" timestamp NOT NULL,
	CONSTRAINT "sessions_refresh_token_unique" UNIQUE("refresh_token")
);
--> statement-breakpoint
CREATE TABLE "socials"."organizer_socials" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizer_id" uuid NOT NULL,
	"name" text NOT NULL,
	"link" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user"."users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"phone_number" text NOT NULL,
	"is_verified" boolean DEFAULT false NOT NULL,
	"first_name" text,
	"last_name" text,
	"email" text,
	"is_show_in_attendees" boolean DEFAULT true NOT NULL,
	"avatar_url" text,
	"stripe_customer_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "users_phone_number_unique" UNIQUE("phone_number")
);
--> statement-breakpoint
CREATE TABLE "marketing"."subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user"."user_saved_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp
);
--> statement-breakpoint
ALTER TABLE "event"."event_attachments" ADD CONSTRAINT "event_attachments_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_counters" ADD CONSTRAINT "event_counters_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."events_line_up" ADD CONSTRAINT "events_line_up_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_members" ADD CONSTRAINT "event_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "user"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_members" ADD CONSTRAINT "event_members_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_members" ADD CONSTRAINT "event_members_role_id_event_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "event"."event_roles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_role_permissions" ADD CONSTRAINT "event_role_permissions_event_role_id_event_roles_id_fk" FOREIGN KEY ("event_role_id") REFERENCES "event"."event_roles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_role_permissions" ADD CONSTRAINT "event_role_permissions_permission_id_permissions_id_fk" FOREIGN KEY ("permission_id") REFERENCES "public"."permissions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_roles" ADD CONSTRAINT "event_roles_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_cart_items" ADD CONSTRAINT "event_ticket_cart_items_cart_id_event_ticket_cart_id_fk" FOREIGN KEY ("cart_id") REFERENCES "event"."event_ticket_cart"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_cart_items" ADD CONSTRAINT "event_ticket_cart_items_ticket_id_event_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "event"."event_tickets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_cart" ADD CONSTRAINT "event_ticket_cart_customer_id_users_id_fk" FOREIGN KEY ("customer_id") REFERENCES "user"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_cart" ADD CONSTRAINT "event_ticket_cart_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_cart" ADD CONSTRAINT "event_ticket_cart_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "user"."organizers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" ADD CONSTRAINT "event_ticket_transactions_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" ADD CONSTRAINT "event_ticket_transactions_cart_id_event_ticket_cart_id_fk" FOREIGN KEY ("cart_id") REFERENCES "event"."event_ticket_cart"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" ADD CONSTRAINT "event_ticket_transactions_customer_id_users_id_fk" FOREIGN KEY ("customer_id") REFERENCES "user"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" ADD CONSTRAINT "event_ticket_transactions_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "user"."organizers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" ADD CONSTRAINT "event_ticket_transactions_intent_id_event_ticket_intent_id_fk" FOREIGN KEY ("intent_id") REFERENCES "payments"."event_ticket_intent"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_tickets" ADD CONSTRAINT "event_tickets_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."events" ADD CONSTRAINT "events_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "user"."organizers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."events" ADD CONSTRAINT "events_event_category_id_event_category_id_fk" FOREIGN KEY ("event_category_id") REFERENCES "event"."event_category"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."events" ADD CONSTRAINT "events_country_country_id_fk" FOREIGN KEY ("country") REFERENCES "common"."country"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments"."event_ticket_intent" ADD CONSTRAINT "event_ticket_intent_customer_id_users_id_fk" FOREIGN KEY ("customer_id") REFERENCES "user"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments"."event_ticket_intent" ADD CONSTRAINT "event_ticket_intent_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments"."event_ticket_intent" ADD CONSTRAINT "event_ticket_intent_cart_id_event_ticket_cart_id_fk" FOREIGN KEY ("cart_id") REFERENCES "event"."event_ticket_cart"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments"."event_ticket_intent" ADD CONSTRAINT "event_ticket_intent_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "user"."organizers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user"."organizers" ADD CONSTRAINT "organizers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "user"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user"."sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "user"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "socials"."organizer_socials" ADD CONSTRAINT "organizer_socials_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "user"."organizers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user"."user_saved_events" ADD CONSTRAINT "user_saved_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "user"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user"."user_saved_events" ADD CONSTRAINT "user_saved_events_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "unique_name" ON "common"."country" USING btree ("name");--> statement-breakpoint
CREATE UNIQUE INDEX "unique_code" ON "common"."country" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "event_category_title_idx" ON "event"."event_category" USING btree ("title");--> statement-breakpoint
CREATE INDEX "event_counters_event_id_idx" ON "event"."event_counters" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "event_counters_counter_type_idx" ON "event"."event_counters" USING btree ("counter_type");--> statement-breakpoint
CREATE INDEX "events_line_up_event_idx" ON "event"."events_line_up" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "event_ticket_cart_items_cart_id_idx" ON "event"."event_ticket_cart_items" USING btree ("cart_id");--> statement-breakpoint
CREATE INDEX "event_ticket_cart_items_ticket_id_idx" ON "event"."event_ticket_cart_items" USING btree ("ticket_id");--> statement-breakpoint
CREATE INDEX "event_ticket_cart_customer_id_idx" ON "event"."event_ticket_cart" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "event_ticket_cart_event_id_idx" ON "event"."event_ticket_cart" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "event_ticket_cart_organizer_id_idx" ON "event"."event_ticket_cart" USING btree ("organizer_id");--> statement-breakpoint
CREATE INDEX "event_ticket_transaction_event_id_idx" ON "event"."event_ticket_transactions" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "event_ticket_transaction_cart_id_idx" ON "event"."event_ticket_transactions" USING btree ("cart_id");--> statement-breakpoint
CREATE INDEX "event_ticket_transaction_customer_id_idx" ON "event"."event_ticket_transactions" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "event_ticket_transaction_organizer_id_idx" ON "event"."event_ticket_transactions" USING btree ("organizer_id");--> statement-breakpoint
CREATE INDEX "event_ticket_transaction_status_idx" ON "event"."event_ticket_transactions" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "event_ticket_transaction_intent_id_idx" ON "event"."event_ticket_transactions" USING btree ("intent_id");--> statement-breakpoint
CREATE INDEX "event_ticket_event_id_idx" ON "event"."event_tickets" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "event_ticket_created_at_idx" ON "event"."event_tickets" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "event_ticket_is_active_idx" ON "event"."event_tickets" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "event_ticket_deleted_at_idx" ON "event"."event_tickets" USING btree ("deleted_at");--> statement-breakpoint
CREATE UNIQUE INDEX "event_slug_idx" ON "event"."events" USING btree ("event_slug");--> statement-breakpoint
CREATE UNIQUE INDEX "event_serial_number_idx" ON "event"."events" USING btree ("serial_number");--> statement-breakpoint
CREATE INDEX "event_organizer_id_idx" ON "event"."events" USING btree ("organizer_id");--> statement-breakpoint
CREATE INDEX "event_created_at_idx" ON "event"."events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "event_is_active_idx" ON "event"."events" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "event_name_idx" ON "event"."events" USING btree ("event_name");--> statement-breakpoint
CREATE INDEX "event_is_public_idx" ON "event"."events" USING btree ("is_public");--> statement-breakpoint
CREATE INDEX "event_deleted_at_idx" ON "event"."events" USING btree ("deleted_at");--> statement-breakpoint
CREATE INDEX "event_start_date_idx" ON "event"."events" USING btree ("start_date");--> statement-breakpoint
CREATE INDEX "event_end_date_idx" ON "event"."events" USING btree ("end_date");--> statement-breakpoint
CREATE INDEX "event_category_idx" ON "event"."events" USING btree ("event_category_id");--> statement-breakpoint
CREATE INDEX "event_ticket_intent_customer_id_idx" ON "payments"."event_ticket_intent" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "event_ticket_intent_event_id_idx" ON "payments"."event_ticket_intent" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "event_ticket_intent_cart_id_idx" ON "payments"."event_ticket_intent" USING btree ("cart_id");--> statement-breakpoint
CREATE INDEX "event_ticket_intent_organizer_id_idx" ON "payments"."event_ticket_intent" USING btree ("organizer_id");--> statement-breakpoint
CREATE INDEX "event_ticket_intent_status_idx" ON "payments"."event_ticket_intent" USING btree ("status");--> statement-breakpoint
CREATE INDEX "organizers_id_idx" ON "user"."organizers" USING btree ("id");--> statement-breakpoint
CREATE INDEX "organizers_user_id_idx" ON "user"."organizers" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "organizers_slug_idx" ON "user"."organizers" USING btree ("organizer_slug");--> statement-breakpoint
CREATE UNIQUE INDEX "refresh_token_idx" ON "user"."sessions" USING btree ("refresh_token");--> statement-breakpoint
CREATE INDEX "expires_at_idx" ON "user"."sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "phone_number_idx" ON "user"."users" USING btree ("phone_number");--> statement-breakpoint
CREATE INDEX "deleted_at_idx" ON "user"."users" USING btree ("deleted_at");