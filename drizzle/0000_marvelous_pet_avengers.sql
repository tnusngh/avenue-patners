CREATE SCHEMA "common";
--> statement-breakpoint
CREATE SCHEMA "event";
--> statement-breakpoint
CREATE SCHEMA "marketing";
--> statement-breakpoint
CREATE SCHEMA "organizer";
--> statement-breakpoint
CREATE SCHEMA "payments";
--> statement-breakpoint
CREATE SCHEMA "user";
--> statement-breakpoint
CREATE TYPE "event"."attachment_type" AS ENUM('image', 'video', 'audio', 'document');--> statement-breakpoint
CREATE TYPE "event"."event_counter_type" AS ENUM('sale_reference');--> statement-breakpoint
CREATE TYPE "event"."promo_discount_type" AS ENUM('percent', 'fixed');--> statement-breakpoint
CREATE TYPE "event"."event_ticket_checkin_status" AS ENUM('pending', 'partial', 'complete');--> statement-breakpoint
CREATE TYPE "event"."event_ticket_transaction_type" AS ENUM('paid', 'comp');--> statement-breakpoint
CREATE TYPE "event"."transaction_status" AS ENUM('completed', 'refunded', 'partially_refunded');--> statement-breakpoint
CREATE TYPE "event"."event_type" AS ENUM('ticketed', 'rsvp');--> statement-breakpoint
CREATE TYPE "marketing"."campaign_status" AS ENUM('draft', 'sent');--> statement-breakpoint
CREATE TYPE "payments"."event_ticket_intent_status" AS ENUM('pending', 'succeeded', 'failed', 'refunded');--> statement-breakpoint
CREATE TYPE "payments"."event_ticket_transaction_refund_status" AS ENUM('pending', 'succeeded', 'failed', 'canceled', 'requires_action');--> statement-breakpoint
CREATE TYPE "payments"."payout_status" AS ENUM('pending', 'succeeded', 'failed');--> statement-breakpoint
CREATE TYPE "user"."user_role" AS ENUM('super_admin', 'user');--> statement-breakpoint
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
CREATE TABLE "common"."permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"label" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "permissions_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "event"."event_attachments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"type" "event"."attachment_type" NOT NULL,
	"url" text NOT NULL,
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
CREATE TABLE "event"."event_checkins_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ticket_id" uuid NOT NULL,
	"cart_item_id" uuid NOT NULL,
	"checkin_id" uuid NOT NULL,
	"checkin_quantity" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "event"."event_checkins" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"transaction_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"checked_in_by" uuid NOT NULL,
	"checkin_quantity" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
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
CREATE TABLE "event"."event_promos_event_tickets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"promo_id" uuid NOT NULL,
	"ticket_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event"."event_promos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizer_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"code" text NOT NULL,
	"discount_type" "event"."promo_discount_type" NOT NULL,
	"discount_value" integer NOT NULL,
	"start_time" timestamp with time zone NOT NULL,
	"end_time" timestamp with time zone NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"max_redeem_amount" integer NOT NULL,
	"stats" jsonb DEFAULT '{"totalRedeemed":0,"timesUsed":0}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "event"."event_ticket_cart_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cart_id" uuid NOT NULL,
	"ticket_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	"price" integer NOT NULL,
	"name" text NOT NULL,
	"description" text,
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
	"intent_id" uuid,
	"transaction_type" "event"."event_ticket_transaction_type" DEFAULT 'paid' NOT NULL,
	"comp_given_by" uuid,
	"customer_first_name" text NOT NULL,
	"customer_last_name" text,
	"customer_email" text NOT NULL,
	"promo_id" uuid,
	"promo_code" text,
	"stripe_charge_id" text,
	"sale_reference" text NOT NULL,
	"transaction_number" serial NOT NULL,
	"receipt_url" text,
	"transaction_amount" integer NOT NULL,
	"platform_fee" integer NOT NULL,
	"organizer_share" integer NOT NULL,
	"net_transaction_amount" integer NOT NULL,
	"stripe_fee" integer NOT NULL,
	"currency" text NOT NULL,
	"status" "event"."transaction_status" DEFAULT 'completed' NOT NULL,
	"refund_amount" integer DEFAULT 0 NOT NULL,
	"checkin_status" "event"."event_ticket_checkin_status" DEFAULT 'pending' NOT NULL,
	"checkin_quantity" integer DEFAULT 0 NOT NULL,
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
	"sold_quantity" integer DEFAULT 0 NOT NULL,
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
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"type" "event"."event_type" NOT NULL,
	"timezone" text NOT NULL,
	"start_date" timestamp with time zone NOT NULL,
	"end_date" timestamp with time zone NOT NULL,
	"open_time" text NOT NULL,
	"category_id" uuid NOT NULL,
	"venue_name" text NOT NULL,
	"venue_address" text NOT NULL,
	"description" text,
	"flyer" text NOT NULL,
	"refund_policy" text NOT NULL,
	"currency" text NOT NULL,
	"country" uuid NOT NULL,
	"is_discoverable" boolean DEFAULT false NOT NULL,
	"is_show_attendee" boolean DEFAULT true NOT NULL,
	"is_public" boolean DEFAULT true NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"stats" jsonb DEFAULT '{"totalOrganizerEarnings":0,"totalPlatformEarnings":0,"totalRefundAmount":0,"successRate":0,"totalTicketsSold":0,"totalTicketsAmount":0}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"latitude" text,
	"longitude" text,
	CONSTRAINT "events_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "marketing"."campaign_contact_lists" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"contact_list_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now(),
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "marketing"."campaign" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"organizer_id" uuid NOT NULL,
	"content" text NOT NULL,
	"status" "marketing"."campaign_status" DEFAULT 'draft' NOT NULL,
	"stats" jsonb DEFAULT '{"emailsSent":0,"smsSent":0,"totalContacts":0,"totalSubscribed":0}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now(),
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "marketing"."contact_lists_contacts" (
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
	"organizer_id" uuid NOT NULL,
	"stats" jsonb DEFAULT '{"totalContacts":0,"totalSubscribed":0}'::jsonb,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now(),
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "payments"."event_ticket_intent" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"customer_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"cart_id" uuid NOT NULL,
	"organizer_id" uuid NOT NULL,
	"stripe_intent_id" text,
	"stripe_customer_id" text,
	"amount" integer NOT NULL,
	"currency" text NOT NULL,
	"customer_first_name" text NOT NULL,
	"customer_last_name" text,
	"customer_email" text NOT NULL,
	"status" "payments"."event_ticket_intent_status" DEFAULT 'pending' NOT NULL,
	"failure_reason" text,
	"succeeded_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"promo_id" uuid,
	"promo_code" text
);
--> statement-breakpoint
CREATE TABLE "payments"."event_ticket_transaction_refund" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"transaction_id" uuid NOT NULL,
	"intent_id" uuid NOT NULL,
	"stripe_refund_id" text NOT NULL,
	"status" "payments"."event_ticket_transaction_refund_status" DEFAULT 'pending' NOT NULL,
	"reason" text NOT NULL,
	"amount" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "organizer"."organizer_customers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"organizer_id" uuid NOT NULL,
	"is_restricted" boolean DEFAULT false NOT NULL,
	"tickets_bought" integer NOT NULL,
	"total_ticket_amount_spent" integer DEFAULT 0 NOT NULL,
	"last_bought_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organizer"."organizer_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"organizer_id" uuid NOT NULL,
	"event_id" uuid,
	"role_id" uuid NOT NULL,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organizer"."organizer_role_permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"role_id" uuid NOT NULL,
	"permission_key" text NOT NULL,
	"state" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organizer"."organizer_roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizer_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"is_default" boolean DEFAULT false,
	"state" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organizer"."organizer_socials" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizer_id" uuid NOT NULL,
	"title" text NOT NULL,
	"link" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organizer"."organizers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"stripe_account_id" text NOT NULL,
	"profile_image" text,
	"cover_image" text,
	"bio" text,
	"email" text NOT NULL,
	"phone" text NOT NULL,
	"slug" text NOT NULL,
	"website" text,
	"is_stripe_onboarded" boolean DEFAULT false NOT NULL,
	"country" text NOT NULL,
	"currency" text DEFAULT 'USD' NOT NULL,
	"stats" jsonb DEFAULT '{"totalPayoutBalanceAmount":0,"totalPayoutPendingAmount":0,"totalPayoutPaidAmount":0,"totalRevenueAmount":0,"totalSaleAmount":0,"totalRefundAmount":0}'::jsonb NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "organizers_email_unique" UNIQUE("email"),
	CONSTRAINT "organizers_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "payments"."payouts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizer_id" uuid NOT NULL,
	"stripe_payout_id" text NOT NULL,
	"status" "payments"."payout_status" DEFAULT 'pending' NOT NULL,
	"amount" integer NOT NULL,
	"currency" text NOT NULL,
	"bank_account_last_four" text NOT NULL,
	"stripe_bank_account" text NOT NULL,
	"arrived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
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
CREATE TABLE "user"."user_saved_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp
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
	"role" "user"."user_role" DEFAULT 'user' NOT NULL,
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
ALTER TABLE "event"."event_attachments" ADD CONSTRAINT "event_attachments_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_checkins_items" ADD CONSTRAINT "event_checkins_items_ticket_id_event_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "event"."event_tickets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_checkins_items" ADD CONSTRAINT "event_checkins_items_cart_item_id_event_ticket_cart_items_id_fk" FOREIGN KEY ("cart_item_id") REFERENCES "event"."event_ticket_cart_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_checkins_items" ADD CONSTRAINT "event_checkins_items_checkin_id_event_checkins_id_fk" FOREIGN KEY ("checkin_id") REFERENCES "event"."event_checkins"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_checkins" ADD CONSTRAINT "event_checkins_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_checkins" ADD CONSTRAINT "event_checkins_transaction_id_event_ticket_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "event"."event_ticket_transactions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_checkins" ADD CONSTRAINT "event_checkins_customer_id_users_id_fk" FOREIGN KEY ("customer_id") REFERENCES "user"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_checkins" ADD CONSTRAINT "event_checkins_checked_in_by_users_id_fk" FOREIGN KEY ("checked_in_by") REFERENCES "user"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_counters" ADD CONSTRAINT "event_counters_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."events_line_up" ADD CONSTRAINT "events_line_up_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_promos_event_tickets" ADD CONSTRAINT "event_promos_event_tickets_promo_id_event_promos_id_fk" FOREIGN KEY ("promo_id") REFERENCES "event"."event_promos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_promos_event_tickets" ADD CONSTRAINT "event_promos_event_tickets_ticket_id_event_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "event"."event_tickets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_promos" ADD CONSTRAINT "event_promos_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_cart_items" ADD CONSTRAINT "event_ticket_cart_items_cart_id_event_ticket_cart_id_fk" FOREIGN KEY ("cart_id") REFERENCES "event"."event_ticket_cart"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_cart_items" ADD CONSTRAINT "event_ticket_cart_items_ticket_id_event_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "event"."event_tickets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_cart" ADD CONSTRAINT "event_ticket_cart_customer_id_users_id_fk" FOREIGN KEY ("customer_id") REFERENCES "user"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_cart" ADD CONSTRAINT "event_ticket_cart_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_cart" ADD CONSTRAINT "event_ticket_cart_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "organizer"."organizers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" ADD CONSTRAINT "event_ticket_transactions_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" ADD CONSTRAINT "event_ticket_transactions_cart_id_event_ticket_cart_id_fk" FOREIGN KEY ("cart_id") REFERENCES "event"."event_ticket_cart"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" ADD CONSTRAINT "event_ticket_transactions_customer_id_users_id_fk" FOREIGN KEY ("customer_id") REFERENCES "user"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" ADD CONSTRAINT "event_ticket_transactions_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "organizer"."organizers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" ADD CONSTRAINT "event_ticket_transactions_intent_id_event_ticket_intent_id_fk" FOREIGN KEY ("intent_id") REFERENCES "payments"."event_ticket_intent"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" ADD CONSTRAINT "event_ticket_transactions_comp_given_by_users_id_fk" FOREIGN KEY ("comp_given_by") REFERENCES "user"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" ADD CONSTRAINT "event_ticket_transactions_promo_id_event_promos_id_fk" FOREIGN KEY ("promo_id") REFERENCES "event"."event_promos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_tickets" ADD CONSTRAINT "event_tickets_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."events" ADD CONSTRAINT "events_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "organizer"."organizers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."events" ADD CONSTRAINT "events_category_id_event_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "event"."event_category"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."events" ADD CONSTRAINT "events_country_country_id_fk" FOREIGN KEY ("country") REFERENCES "common"."country"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketing"."campaign_contact_lists" ADD CONSTRAINT "campaign_contact_lists_campaign_id_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "marketing"."campaign"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketing"."campaign_contact_lists" ADD CONSTRAINT "campaign_contact_lists_contact_list_id_contact_lists_id_fk" FOREIGN KEY ("contact_list_id") REFERENCES "marketing"."contact_lists"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketing"."campaign" ADD CONSTRAINT "campaign_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "organizer"."organizers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketing"."contact_lists_contacts" ADD CONSTRAINT "contact_lists_contacts_contact_list_id_contact_lists_id_fk" FOREIGN KEY ("contact_list_id") REFERENCES "marketing"."contact_lists"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketing"."contact_lists_contacts" ADD CONSTRAINT "contact_lists_contacts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "user"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketing"."contact_lists_contacts" ADD CONSTRAINT "contact_lists_contacts_organizer_customer_id_organizer_customers_id_fk" FOREIGN KEY ("organizer_customer_id") REFERENCES "organizer"."organizer_customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments"."event_ticket_intent" ADD CONSTRAINT "event_ticket_intent_customer_id_users_id_fk" FOREIGN KEY ("customer_id") REFERENCES "user"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments"."event_ticket_intent" ADD CONSTRAINT "event_ticket_intent_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments"."event_ticket_intent" ADD CONSTRAINT "event_ticket_intent_cart_id_event_ticket_cart_id_fk" FOREIGN KEY ("cart_id") REFERENCES "event"."event_ticket_cart"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments"."event_ticket_intent" ADD CONSTRAINT "event_ticket_intent_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "organizer"."organizers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments"."event_ticket_intent" ADD CONSTRAINT "event_ticket_intent_promo_id_event_promos_id_fk" FOREIGN KEY ("promo_id") REFERENCES "event"."event_promos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments"."event_ticket_transaction_refund" ADD CONSTRAINT "event_ticket_transaction_refund_transaction_id_event_ticket_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "event"."event_ticket_transactions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments"."event_ticket_transaction_refund" ADD CONSTRAINT "event_ticket_transaction_refund_intent_id_event_ticket_intent_id_fk" FOREIGN KEY ("intent_id") REFERENCES "payments"."event_ticket_intent"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizer"."organizer_customers" ADD CONSTRAINT "organizer_customers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "user"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizer"."organizer_customers" ADD CONSTRAINT "organizer_customers_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "organizer"."organizers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizer"."organizer_members" ADD CONSTRAINT "organizer_members_role_id_organizer_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "organizer"."organizer_roles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizer"."organizer_role_permissions" ADD CONSTRAINT "organizer_role_permissions_role_id_organizer_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "organizer"."organizer_roles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizer"."organizer_socials" ADD CONSTRAINT "organizer_socials_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "organizer"."organizers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizer"."organizers" ADD CONSTRAINT "organizers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "user"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments"."payouts" ADD CONSTRAINT "payouts_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "organizer"."organizers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user"."sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "user"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user"."user_saved_events" ADD CONSTRAINT "user_saved_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "user"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user"."user_saved_events" ADD CONSTRAINT "user_saved_events_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "unique_name" ON "common"."country" USING btree ("name");--> statement-breakpoint
CREATE UNIQUE INDEX "unique_code" ON "common"."country" USING btree ("code");--> statement-breakpoint
CREATE INDEX "permissions_key_idx" ON "common"."permissions" USING btree ("key");--> statement-breakpoint
CREATE UNIQUE INDEX "event_category_title_idx" ON "event"."event_category" USING btree ("title");--> statement-breakpoint
CREATE INDEX "event_checkins_items_ticket_id_idx" ON "event"."event_checkins_items" USING btree ("ticket_id");--> statement-breakpoint
CREATE INDEX "event_checkins_items_cart_item_id_idx" ON "event"."event_checkins_items" USING btree ("cart_item_id");--> statement-breakpoint
CREATE INDEX "event_checkins_items_checkin_id_idx" ON "event"."event_checkins_items" USING btree ("checkin_id");--> statement-breakpoint
CREATE INDEX "event_ticket_transactions_checkin_event_id_idx" ON "event"."event_checkins" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "event_ticket_transactions_checkin_transaction_id_idx" ON "event"."event_checkins" USING btree ("transaction_id");--> statement-breakpoint
CREATE INDEX "event_ticket_transactions_checkin_customer_id_idx" ON "event"."event_checkins" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "event_counters_event_id_idx" ON "event"."event_counters" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "event_counters_counter_type_idx" ON "event"."event_counters" USING btree ("counter_type");--> statement-breakpoint
CREATE INDEX "events_line_up_event_idx" ON "event"."events_line_up" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "event_promos_event_tickets_promo_id_idx" ON "event"."event_promos_event_tickets" USING btree ("promo_id");--> statement-breakpoint
CREATE INDEX "event_promos_event_tickets_ticket_id_idx" ON "event"."event_promos_event_tickets" USING btree ("ticket_id");--> statement-breakpoint
CREATE INDEX "event_promos_event_id_idx" ON "event"."event_promos" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "event_promos_organizer_id_idx" ON "event"."event_promos" USING btree ("organizer_id");--> statement-breakpoint
CREATE INDEX "event_promos_code_idx" ON "event"."event_promos" USING btree ("code");--> statement-breakpoint
CREATE INDEX "event_ticket_cart_items_cart_id_idx" ON "event"."event_ticket_cart_items" USING btree ("cart_id");--> statement-breakpoint
CREATE INDEX "event_ticket_cart_items_ticket_id_idx" ON "event"."event_ticket_cart_items" USING btree ("ticket_id");--> statement-breakpoint
CREATE INDEX "event_ticket_cart_items_cart_id_ticket_id_idx" ON "event"."event_ticket_cart_items" USING btree ("ticket_id","cart_id");--> statement-breakpoint
CREATE INDEX "event_ticket_cart_customer_id_idx" ON "event"."event_ticket_cart" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "event_ticket_cart_event_id_idx" ON "event"."event_ticket_cart" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "event_ticket_cart_organizer_id_idx" ON "event"."event_ticket_cart" USING btree ("organizer_id");--> statement-breakpoint
CREATE INDEX "event_ticket_transaction_event_id_idx" ON "event"."event_ticket_transactions" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "event_ticket_transaction_cart_id_idx" ON "event"."event_ticket_transactions" USING btree ("cart_id");--> statement-breakpoint
CREATE INDEX "event_ticket_transaction_customer_id_idx" ON "event"."event_ticket_transactions" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "event_ticket_transaction_organizer_id_idx" ON "event"."event_ticket_transactions" USING btree ("organizer_id");--> statement-breakpoint
CREATE INDEX "event_ticket_transaction_status_idx" ON "event"."event_ticket_transactions" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "event_ticket_transaction_number_idx" ON "event"."event_ticket_transactions" USING btree ("transaction_number");--> statement-breakpoint
CREATE UNIQUE INDEX "event_ticket_transaction_intent_id_idx" ON "event"."event_ticket_transactions" USING btree ("intent_id");--> statement-breakpoint
CREATE INDEX "event_ticket_event_id_idx" ON "event"."event_tickets" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "event_ticket_created_at_idx" ON "event"."event_tickets" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "event_ticket_is_active_idx" ON "event"."event_tickets" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "event_ticket_deleted_at_idx" ON "event"."event_tickets" USING btree ("deleted_at");--> statement-breakpoint
CREATE UNIQUE INDEX "event_slug_idx" ON "event"."events" USING btree ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX "event_serial_number_idx" ON "event"."events" USING btree ("serial_number");--> statement-breakpoint
CREATE INDEX "event_organizer_id_idx" ON "event"."events" USING btree ("organizer_id");--> statement-breakpoint
CREATE INDEX "event_created_at_idx" ON "event"."events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "event_is_active_idx" ON "event"."events" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "event_name_idx" ON "event"."events" USING btree ("name");--> statement-breakpoint
CREATE INDEX "event_is_public_idx" ON "event"."events" USING btree ("is_public");--> statement-breakpoint
CREATE INDEX "event_deleted_at_idx" ON "event"."events" USING btree ("deleted_at");--> statement-breakpoint
CREATE INDEX "event_start_date_idx" ON "event"."events" USING btree ("start_date");--> statement-breakpoint
CREATE INDEX "event_end_date_idx" ON "event"."events" USING btree ("end_date");--> statement-breakpoint
CREATE INDEX "event_category_idx" ON "event"."events" USING btree ("category_id");--> statement-breakpoint
CREATE UNIQUE INDEX "campaign_contact_lists_unique_idx" ON "marketing"."campaign_contact_lists" USING btree ("campaign_id","contact_list_id");--> statement-breakpoint
CREATE INDEX "campaign_contact_lists_campaign_id_idx" ON "marketing"."campaign_contact_lists" USING btree ("campaign_id");--> statement-breakpoint
CREATE INDEX "campaign_contact_lists_contact_list_id_idx" ON "marketing"."campaign_contact_lists" USING btree ("contact_list_id");--> statement-breakpoint
CREATE INDEX "campaign_organizer_id_idx" ON "marketing"."campaign" USING btree ("organizer_id");--> statement-breakpoint
CREATE INDEX "contact_lists_contacts_contact_list_id_idx" ON "marketing"."contact_lists_contacts" USING btree ("contact_list_id");--> statement-breakpoint
CREATE INDEX "contact_lists_contacts_user_id_idx" ON "marketing"."contact_lists_contacts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "contact_lists_contacts_organizer_customer_id_idx" ON "marketing"."contact_lists_contacts" USING btree ("organizer_customer_id");--> statement-breakpoint
CREATE INDEX "contact_lists_organizer_id_idx" ON "marketing"."contact_lists" USING btree ("organizer_id");--> statement-breakpoint
CREATE INDEX "event_ticket_intent_customer_id_idx" ON "payments"."event_ticket_intent" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "event_ticket_intent_event_id_idx" ON "payments"."event_ticket_intent" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "event_ticket_intent_cart_id_idx" ON "payments"."event_ticket_intent" USING btree ("cart_id");--> statement-breakpoint
CREATE INDEX "event_ticket_intent_organizer_id_idx" ON "payments"."event_ticket_intent" USING btree ("organizer_id");--> statement-breakpoint
CREATE INDEX "event_ticket_intent_status_idx" ON "payments"."event_ticket_intent" USING btree ("status");--> statement-breakpoint
CREATE INDEX "event_ticket_transaction_refund_transaction_id_idx" ON "payments"."event_ticket_transaction_refund" USING btree ("transaction_id");--> statement-breakpoint
CREATE INDEX "event_ticket_transaction_refund_intent_id_idx" ON "payments"."event_ticket_transaction_refund" USING btree ("intent_id");--> statement-breakpoint
CREATE INDEX "organizer_customers_customer_id_idx" ON "organizer"."organizer_customers" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "organizer_customers_organizer_id_idx" ON "organizer"."organizer_customers" USING btree ("organizer_id");--> statement-breakpoint
CREATE UNIQUE INDEX "organizer_customers_organizer_customer_unique_idx" ON "organizer"."organizer_customers" USING btree ("organizer_id","user_id");--> statement-breakpoint
CREATE INDEX "organizer_members_user_id_idx" ON "organizer"."organizer_members" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "organizer_members_organizer_id_idx" ON "organizer"."organizer_members" USING btree ("organizer_id");--> statement-breakpoint
CREATE INDEX "organizer_members_event_id_idx" ON "organizer"."organizer_members" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "organizer_role_permissions_role_id_idx" ON "organizer"."organizer_role_permissions" USING btree ("role_id");--> statement-breakpoint
CREATE INDEX "organizer_role_permissions_permission_key_idx" ON "organizer"."organizer_role_permissions" USING btree ("permission_key");--> statement-breakpoint
CREATE INDEX "organizer_roles_organizer_id_idx" ON "organizer"."organizer_roles" USING btree ("organizer_id");--> statement-breakpoint
CREATE INDEX "organizer_socials_organizer_id_idx" ON "organizer"."organizer_socials" USING btree ("organizer_id");--> statement-breakpoint
CREATE INDEX "organizers_id_idx" ON "organizer"."organizers" USING btree ("id");--> statement-breakpoint
CREATE INDEX "organizers_user_id_idx" ON "organizer"."organizers" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "organizers_slug_idx" ON "organizer"."organizers" USING btree ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX "refresh_token_idx" ON "user"."sessions" USING btree ("refresh_token");--> statement-breakpoint
CREATE INDEX "expires_at_idx" ON "user"."sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "phone_number_idx" ON "user"."users" USING btree ("phone_number");--> statement-breakpoint
CREATE INDEX "deleted_at_idx" ON "user"."users" USING btree ("deleted_at");