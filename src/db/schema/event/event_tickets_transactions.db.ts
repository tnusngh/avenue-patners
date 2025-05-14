import { index, integer, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import eventSchema from ".";
import { eventsTable } from "./events.db";
import { eventTicketsTable } from "./event_tickets.db";
import { eventTicketIntentTable } from "../payments/event_ticket_intent.db";
import { userTable } from "../user/users.db";
import { enumToPgEnum } from "../../../lib";
import { organizersTable } from "../user/organizers.db";

export enum TransactionStatus {
  COMPLETED = "completed",
  REFUNDED = "refunded",
  PARTIALLY_REFUNDED = "partially_refunded",
}

export const transactionStatusEnum = eventSchema.enum(
  "transaction_status",
  enumToPgEnum(TransactionStatus),
);

export const eventTicketTransactionTable = eventSchema.table(
  "event_ticket_transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    saleReference: text("sale_reference").notNull(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => eventsTable.id),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => eventTicketsTable.id),
    intentId: uuid("intent_id")
      .notNull()
      .unique()
      .references(() => eventTicketIntentTable.id),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => userTable.id),
    organizerId: uuid("organizer_id")
      .notNull()
      .references(() => organizersTable.id),

    // payment details
    ticketQuantity: integer("ticket_quantity").notNull(),
    totalAmount: integer("total_amount").notNull(),
    currency: text("currency").notNull(),
    platformFee: integer("platform_fee").notNull(),
    stripeFee: integer("stripe_fee").notNull(),
    organizerShare: integer("organizer_share").notNull(),
    netTransactionAmount: integer("net_transaction_amount").notNull(),
    ticketPrice: text("ticket_price").notNull(),

    // transaction status
    status: transactionStatusEnum("status").notNull().default(TransactionStatus.COMPLETED),
    stripeChargeId: text("stripe_charge_id").notNull(),
    receiptUrl: text("receipt_url"),

    // Refund related fields
    refundAmount: integer("refund_amount").$default(() => 0),
    refundReason: text("refund_reason"),
    refundDate: timestamp("refund_date", { withTimezone: true }),

    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("event_ticket_transaction_event_id_idx").on(table.eventId),
    index("event_ticket_transaction_ticket_id_idx").on(table.ticketId),
    index("event_ticket_transaction_customer_id_idx").on(table.customerId),
    index("event_ticket_transaction_organizer_id_idx").on(table.organizerId),
    index("event_ticket_transaction_status_idx").on(table.status),
    uniqueIndex("event_ticket_transaction_intent_id_idx").on(table.intentId),
  ],
);

export type EventTicketTransaction = typeof eventTicketTransactionTable.$inferSelect;
export type NewEventTicketTransaction = typeof eventTicketTransactionTable.$inferInsert;
export type UpdateEventTicketTransaction = Partial<NewEventTicketTransaction>;
