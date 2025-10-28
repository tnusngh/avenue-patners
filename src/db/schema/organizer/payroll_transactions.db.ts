import { uuid, text, decimal, timestamp, index, jsonb } from "drizzle-orm/pg-core";
import { organizerSchema } from ".";
import { organizerMembersTable } from "./organizer_members.db";
import { organizersTable } from "./organizers.db";
import { relations } from "drizzle-orm";
import { enumToPgEnum } from "@/lib";

export enum PayrollTransactionStatus {
  PENDING = "pending",
  SUCCESS = "success",
  FAILED = "failed",
  CANCELLED = "cancelled",
}

export const payrollTransactionStatusEnum = organizerSchema.enum(
  "payroll_transaction_status",
  enumToPgEnum(PayrollTransactionStatus),
);

export interface PayrollTransactionMetadata {
  // Legacy metadata - most fields moved to individual columns
  // Only keep truly dynamic/flexible data here
  [key: string]: any;
}

export const payrollTransactionsTable = organizerSchema.table(
  "payroll_transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizerId: uuid("organizer_id")
      .notNull()
      .references(() => organizersTable.id),
    memberId: uuid("member_id").references(() => organizerMembersTable.id), // Nullable for wallet topups

    // Payment details
    amount: decimal("amount", { precision: 10, scale: 2 }).notNull(),
    currency: text("currency").notNull().default("USD"),

    // Status tracking
    status: payrollTransactionStatusEnum("status")
      .notNull()
      .default(PayrollTransactionStatus.PENDING),

    // Stripe integration
    stripeTransferId: text("stripe_transfer_id"), // Stripe transfer ID when successful

    // Optional description for this payment
    description: text("description"),

    // Batch grouping - groups payments from same bulk request
    paymentBatch: uuid("payment_batch").notNull(),

    // Payment period information (e.g., "March 2024", "Week of 3/15")
    paymentPeriod: text("payment_period"),

    // Additional notes for this payment
    notes: text("notes"),

    // Error message if transaction failed
    error: text("error"),

    // Stripe-specific error details
    stripeFailureReason: text("stripe_failure_reason"),

    // Stripe charge IDs associated with this transaction
    stripeCharges: jsonb("stripe_charges").$type<string[]>(),

    // Flexible metadata for additional information (legacy - most fields moved to individual columns)
    metadata: jsonb("metadata").default({}).$type<PayrollTransactionMetadata>().notNull(),

    // Timestamps
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    processedAt: timestamp("processed_at", { withTimezone: true }), // When payment was completed
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("payroll_transactions_organizer_id_idx").on(table.organizerId),
    index("payroll_transactions_member_id_idx").on(table.memberId),
    index("payroll_transactions_batch_idx").on(table.paymentBatch),
    index("payroll_transactions_status_idx").on(table.status),
    index("payroll_transactions_created_at_idx").on(table.createdAt),
    index("payroll_transactions_payment_period_idx").on(table.paymentPeriod),
    index("payroll_transactions_error_idx").on(table.error),
  ],
);

export const payrollTransactionsTableRelations = relations(payrollTransactionsTable, ({ one }) => ({
  organizer: one(organizersTable, {
    fields: [payrollTransactionsTable.organizerId],
    references: [organizersTable.id],
  }),
  member: one(organizerMembersTable, {
    fields: [payrollTransactionsTable.memberId],
    references: [organizerMembersTable.id],
  }),
}));

export type PayrollTransaction = typeof payrollTransactionsTable.$inferSelect;
export type NewPayrollTransaction = typeof payrollTransactionsTable.$inferInsert;
export type UpdatePayrollTransaction = Partial<NewPayrollTransaction>;
