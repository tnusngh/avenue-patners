ALTER TABLE "organizer"."payroll_transactions" ADD COLUMN "payment_period" text;--> statement-breakpoint
ALTER TABLE "organizer"."payroll_transactions" ADD COLUMN "notes" text;--> statement-breakpoint
ALTER TABLE "organizer"."payroll_transactions" ADD COLUMN "error" text;--> statement-breakpoint
ALTER TABLE "organizer"."payroll_transactions" ADD COLUMN "stripe_failure_reason" text;--> statement-breakpoint
ALTER TABLE "organizer"."payroll_transactions" ADD COLUMN "stripe_charges" jsonb;--> statement-breakpoint
CREATE INDEX "organizer_members_events_member_id_idx" ON "organizer"."organizer_members_events" USING btree ("member_id");--> statement-breakpoint
CREATE INDEX "payroll_transactions_payment_period_idx" ON "organizer"."payroll_transactions" USING btree ("payment_period");--> statement-breakpoint
CREATE INDEX "payroll_transactions_error_idx" ON "organizer"."payroll_transactions" USING btree ("error");