import { integer, text, timestamp } from "drizzle-orm/pg-core";
import paymentsSchema from "@/db/schema/payments/index";
import { uuid } from "drizzle-orm/pg-core";
import { organizersTable } from "@/db/schema";
import { enumToPgEnum } from "@/lib";
import { relations } from "drizzle-orm";

export enum PayoutStatus {
  PENDING = "pending",
  SUCCEEDED = "succeeded",
  FAILED = "failed",
}

export enum PayoutType {
  INSTANT = "instant",
  STANDARD = "standard",
}

export const payoutTypeEnum = paymentsSchema.enum("payout_type", enumToPgEnum(PayoutType));
export const payoutStatusEnum = paymentsSchema.enum("payout_status", enumToPgEnum(PayoutStatus));

export const payoutsTable = paymentsSchema.table("payouts", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizerId: uuid("organizer_id")
    .notNull()
    .references(() => organizersTable.id),
  stripePayoutId: text().notNull(),
  payout_type: payoutTypeEnum("payout_type").notNull(),
  status: payoutStatusEnum("status").notNull().default(PayoutStatus.PENDING),
  amount: integer("amount").notNull(),
  currency: text("currency").notNull(),
  bankAccountLastFour: text("bank_account_last_four").notNull(),
  stripeBankAccountId: text("stripe_bank_account").notNull(),
  arrivedAt: timestamp("arrived_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});

export const payoutsRelations = relations(payoutsTable, ({ one }) => ({
  organizer: one(organizersTable, {
    fields: [payoutsTable.organizerId],
    references: [organizersTable.id],
  }),
}));

export type Payout = typeof payoutsTable.$inferSelect;
export type NewPayout = typeof payoutsTable.$inferInsert;
export type UpdatePayout = Partial<NewPayout>;
