CREATE SCHEMA "organizer";
--> statement-breakpoint
ALTER TABLE "user"."organizers" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "user"."organizers" SET SCHEMA "organizer";
--> statement-breakpoint
ALTER TABLE "event"."event_ticket_cart" DROP CONSTRAINT "event_ticket_cart_organizer_id_organizers_id_fk";
--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" DROP CONSTRAINT "event_ticket_transactions_organizer_id_organizers_id_fk";
--> statement-breakpoint
ALTER TABLE "event"."events" DROP CONSTRAINT "events_organizer_id_organizers_id_fk";
--> statement-breakpoint
ALTER TABLE "payments"."event_ticket_intent" DROP CONSTRAINT "event_ticket_intent_organizer_id_organizers_id_fk";
--> statement-breakpoint
ALTER TABLE "payments"."payouts" DROP CONSTRAINT "payouts_organizer_id_organizers_id_fk";
--> statement-breakpoint
ALTER TABLE "socials"."organizer_socials" DROP CONSTRAINT "organizer_socials_organizer_id_organizers_id_fk";
--> statement-breakpoint
ALTER TABLE "event"."event_ticket_cart" ADD CONSTRAINT "event_ticket_cart_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "organizer"."organizers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."event_ticket_transactions" ADD CONSTRAINT "event_ticket_transactions_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "organizer"."organizers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event"."events" ADD CONSTRAINT "events_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "organizer"."organizers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments"."event_ticket_intent" ADD CONSTRAINT "event_ticket_intent_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "organizer"."organizers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments"."payouts" ADD CONSTRAINT "payouts_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "organizer"."organizers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "socials"."organizer_socials" ADD CONSTRAINT "organizer_socials_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "organizer"."organizers"("id") ON DELETE no action ON UPDATE no action;