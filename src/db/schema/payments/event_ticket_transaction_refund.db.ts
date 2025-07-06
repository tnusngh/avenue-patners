import { index, integer, text, timestamp, uuid } from "drizzle-orm/pg-core";
import paymentsSchema from ".";
import { eventTicketTransactionTable } from "../event/event_tickets_transactions.db";
import { eventTicketIntentTable } from "./event_ticket_intent.db";
import { relations } from "drizzle-orm";
import { enumToPgEnum } from "@/lib";

export enum EventTicketTransactionRefundStatus {
  PENDING = "pending",
  SUCCEEDED = "succeeded",
  FAILED = "failed",
  CANCELED = "canceled",
  REQUIRES_ACTION = "requires_action",
}

export const eventTicketTransactionRefundStatusEnum = paymentsSchema.enum(
  "event_ticket_transaction_refund_status",
  enumToPgEnum(EventTicketTransactionRefundStatus),
);

export const eventTicketTransactionRefundTable = paymentsSchema.table(
  "event_ticket_transaction_refund",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    transactionId: uuid("transaction_id")
      .notNull()
      .references(() => eventTicketTransactionTable.id),
    intentId: uuid("intent_id")
      .notNull()
      .references(() => eventTicketIntentTable.id),
    stripeRefundId: text("stripe_refund_id").notNull(),
    status: eventTicketTransactionRefundStatusEnum("status")
      .notNull()
      .default(EventTicketTransactionRefundStatus.PENDING),
    reason: text("reason").notNull(),
    amount: integer("amount").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("event_ticket_transaction_refund_transaction_id_idx").on(table.transactionId),
    index("event_ticket_transaction_refund_intent_id_idx").on(table.intentId),
  ],
);

export type NewEventTicketTransactionRefund = typeof eventTicketTransactionRefundTable.$inferInsert;
export type EventTicketTransactionRefund = typeof eventTicketTransactionRefundTable.$inferSelect;
export type UpdateEventTicketTransactionRefund = Partial<
  typeof eventTicketTransactionRefundTable.$inferInsert
>;

export const eventTicketTransactionRefundRelations = relations(
  eventTicketTransactionRefundTable,
  ({ one }) => ({
    transaction: one(eventTicketTransactionTable, {
      fields: [eventTicketTransactionRefundTable.transactionId],
      references: [eventTicketTransactionTable.id],
    }),
    intent: one(eventTicketIntentTable, {
      fields: [eventTicketTransactionRefundTable.intentId],
      references: [eventTicketIntentTable.id],
    }),
  }),
);
