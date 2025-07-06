ALTER TABLE "marketing"."contact_lists_items" RENAME TO "contact_lists_contacts";--> statement-breakpoint
ALTER TABLE "marketing"."contact_lists_contacts" DROP CONSTRAINT "contact_lists_items_contact_list_id_contact_lists_id_fk";
--> statement-breakpoint
ALTER TABLE "marketing"."contact_lists_contacts" DROP CONSTRAINT "contact_lists_items_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "marketing"."contact_lists_contacts" DROP CONSTRAINT "contact_lists_items_organizer_customer_id_organizer_customers_id_fk";
--> statement-breakpoint
DROP INDEX "marketing"."contact_lists_items_contact_list_id_idx";--> statement-breakpoint
DROP INDEX "marketing"."contact_lists_items_user_id_idx";--> statement-breakpoint
DROP INDEX "marketing"."contact_lists_items_organizer_customer_id_idx";--> statement-breakpoint
ALTER TABLE "marketing"."contact_lists_contacts" ADD CONSTRAINT "contact_lists_contacts_contact_list_id_contact_lists_id_fk" FOREIGN KEY ("contact_list_id") REFERENCES "marketing"."contact_lists"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketing"."contact_lists_contacts" ADD CONSTRAINT "contact_lists_contacts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "user"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketing"."contact_lists_contacts" ADD CONSTRAINT "contact_lists_contacts_organizer_customer_id_organizer_customers_id_fk" FOREIGN KEY ("organizer_customer_id") REFERENCES "organizer"."organizer_customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contact_lists_contacts_contact_list_id_idx" ON "marketing"."contact_lists_contacts" USING btree ("contact_list_id");--> statement-breakpoint
CREATE INDEX "contact_lists_contacts_user_id_idx" ON "marketing"."contact_lists_contacts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "contact_lists_contacts_organizer_customer_id_idx" ON "marketing"."contact_lists_contacts" USING btree ("organizer_customer_id");