CREATE TYPE "organizer"."payroll_transaction_status" AS ENUM('pending', 'success', 'failed', 'cancelled');--> statement-breakpoint
ALTER TYPE "organizer"."permission_key" ADD VALUE 'payroll.create';--> statement-breakpoint
ALTER TYPE "organizer"."permission_key" ADD VALUE 'payroll.read';--> statement-breakpoint
ALTER TYPE "organizer"."permission_key" ADD VALUE 'payroll.update';--> statement-breakpoint
ALTER TYPE "organizer"."permission_key" ADD VALUE 'payroll.delete';--> statement-breakpoint
ALTER TYPE "organizer"."permission_key" ADD VALUE 'payroll.process';--> statement-breakpoint
ALTER TYPE "organizer"."permission_key" ADD VALUE 'payroll.reports';--> statement-breakpoint
CREATE TABLE "organizer"."payroll_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizer_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"amount" numeric(10, 2) NOT NULL,
	"currency" text DEFAULT 'USD' NOT NULL,
	"status" "organizer"."payroll_transaction_status" DEFAULT 'pending' NOT NULL,
	"stripe_transfer_id" text,
	"description" text,
	"payment_batch" uuid NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "organizer"."organizer_members" ALTER COLUMN "stats" SET DEFAULT '{"totalPayoutPaidAmount":0,"payrollType":"custom","isPayrollEnabled":true}'::jsonb;--> statement-breakpoint
ALTER TABLE "organizer"."payroll_transactions" ADD CONSTRAINT "payroll_transactions_organizer_id_organizers_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "organizer"."organizers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizer"."payroll_transactions" ADD CONSTRAINT "payroll_transactions_member_id_organizer_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "organizer"."organizer_members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "payroll_transactions_organizer_id_idx" ON "organizer"."payroll_transactions" USING btree ("organizer_id");--> statement-breakpoint
CREATE INDEX "payroll_transactions_member_id_idx" ON "organizer"."payroll_transactions" USING btree ("member_id");--> statement-breakpoint
CREATE INDEX "payroll_transactions_batch_idx" ON "organizer"."payroll_transactions" USING btree ("payment_batch");--> statement-breakpoint
CREATE INDEX "payroll_transactions_status_idx" ON "organizer"."payroll_transactions" USING btree ("status");--> statement-breakpoint
CREATE INDEX "payroll_transactions_created_at_idx" ON "organizer"."payroll_transactions" USING btree ("created_at");