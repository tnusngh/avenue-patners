CREATE SCHEMA "event";
--> statement-breakpoint
CREATE SCHEMA "marketing";
--> statement-breakpoint
CREATE SCHEMA "socials";
--> statement-breakpoint
CREATE SCHEMA "user";
--> statement-breakpoint
CREATE TYPE "event"."event_type" AS ENUM('ticketed', 'rsvp');--> statement-breakpoint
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
CREATE TABLE "event"."event_tickets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"name" text NOT NULL,
	"quantity" integer NOT NULL,
	"price" integer NOT NULL,
	"start_date" timestamp with time zone NOT NULL,
	"end_date" timestamp with time zone NOT NULL,
	"min_purchase_power" integer NOT NULL,
	"max_purchase_power" integer NOT NULL,
	"description" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "event"."events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizer_id" uuid NOT NULL,
	"event_name" text NOT NULL,
	"event_slug" text NOT NULL,
	"event_type" "event"."event_type" NOT NULL,
	"timezone" text NOT NULL,
	"start_date" timestamp with time zone NOT NULL,
	"end_date" timestamp with time zone NOT NULL,
	"open_time" text NOT NULL,
	"category" text NOT NULL,
	"venue_name" text NOT NULL,
	"venue_address" text NOT NULL,
	"event_description" text,
	"event_flyer" text NOT NULL,
	"refund_policy" text NOT NULL,
	"currency" text NOT NULL,
	"country" text NOT NULL,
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
CREATE TABLE "event"."saved_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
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
ALTER TABLE "event"."events_line_up" ADD CONSTRAINT "events_line_up_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_members" ADD CONSTRAINT "event_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "user"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_members" ADD CONSTRAINT "event_members_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_members" ADD CONSTRAINT "event_members_role_id_event_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "event"."event_roles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_role_permissions" ADD CONSTRAINT "event_role_permissions_event_role_id_event_roles_id_fk" FOREIGN KEY ("event_role_id") REFERENCES "event"."event_roles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_role_permissions" ADD CONSTRAINT "event_role_permissions_permission_id_permissions_id_fk" FOREIGN KEY ("permission_id") REFERENCES "public"."permissions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_roles" ADD CONSTRAINT "event_roles_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_tickets" ADD CONSTRAINT "event_tickets_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."events" ADD CONSTRAINT "events_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "user"."organizers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."saved_events" ADD CONSTRAINT "saved_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "user"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."saved_events" ADD CONSTRAINT "saved_events_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "event"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user"."organizers" ADD CONSTRAINT "organizers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "user"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user"."sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "user"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "socials"."organizer_socials" ADD CONSTRAINT "organizer_socials_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "user"."organizers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "events_line_up_event_idx" ON "event"."events_line_up" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "event_ticket_event_id_idx" ON "event"."event_tickets" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "event_ticket_created_at_idx" ON "event"."event_tickets" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "event_ticket_is_active_idx" ON "event"."event_tickets" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "event_ticket_deleted_at_idx" ON "event"."event_tickets" USING btree ("deleted_at");--> statement-breakpoint
CREATE UNIQUE INDEX "event_slug_idx" ON "event"."events" USING btree ("event_slug");--> statement-breakpoint
CREATE INDEX "event_organizer_id_idx" ON "event"."events" USING btree ("organizer_id");--> statement-breakpoint
CREATE INDEX "event_created_at_idx" ON "event"."events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "event_is_active_idx" ON "event"."events" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "event_name_idx" ON "event"."events" USING btree ("event_name");--> statement-breakpoint
CREATE INDEX "event_is_public_idx" ON "event"."events" USING btree ("is_public");--> statement-breakpoint
CREATE INDEX "event_deleted_at_idx" ON "event"."events" USING btree ("deleted_at");--> statement-breakpoint
CREATE INDEX "organizers_id_idx" ON "user"."organizers" USING btree ("id");--> statement-breakpoint
CREATE INDEX "organizers_user_id_idx" ON "user"."organizers" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "organizers_slug_idx" ON "user"."organizers" USING btree ("organizer_slug");--> statement-breakpoint
CREATE UNIQUE INDEX "refresh_token_idx" ON "user"."sessions" USING btree ("refresh_token");--> statement-breakpoint
CREATE INDEX "expires_at_idx" ON "user"."sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "phone_number_idx" ON "user"."users" USING btree ("phone_number");--> statement-breakpoint
CREATE INDEX "deleted_at_idx" ON "user"."users" USING btree ("deleted_at");