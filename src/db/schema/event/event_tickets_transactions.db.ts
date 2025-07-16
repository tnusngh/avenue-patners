import { index, integer, serial, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { eventSchema } from ".";
import { eventsTable } from "./events.db";
import { eventTicketIntentTable } from "../payments/event_ticket_intent.db";
import { userTable } from "../user/users.db";
import { enumToPgEnum } from "../../../lib";
import { organizersTable } from "../organizer/organizers.db";
import { eventTicketCartTable } from "./event_ticket_cart.db";
import { relations } from "drizzle-orm";
import { eventCheckinsTable } from "@/db/schema/event/event_checkins.db";
import { eventPromosTable } from "@/db/schema/event/event_promos.db";
import { eventTicketTransactionRefundTable } from "../payments/event_ticket_transaction_refund.db";

export enum TransactionStatus {
  COMPLETED = "completed",
  REFUNDED = "refunded",
  PARTIALLY_REFUNDED = "partially_refunded",
}

export const transactionStatusEnum = eventSchema.enum(
  "transaction_status",
  enumToPgEnum(TransactionStatus),
);

export enum TicketTransactionCheckinStatus {
  PENDING = "pending",
  PARTIAL = "partial",
  COMPLETE = "complete",
}

export const ticketTransactionStatusEnum = eventSchema.enum(
  "event_ticket_checkin_status",
  enumToPgEnum(TicketTransactionCheckinStatus),
);

export enum TicketTransactionType {
  PAID = "paid",
  COMP = "comp",
  WALKIN = "walk_in",
}

export const ticketTransactionTypeEnum = eventSchema.enum(
  "event_ticket_transaction_type",
  enumToPgEnum(TicketTransactionType),
);

export const eventTicketTransactionTable = eventSchema.table(
  "event_ticket_transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => eventsTable.id),
    cartId: uuid("cart_id")
      .notNull()
      .references(() => eventTicketCartTable.id),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => userTable.id),
    organizerId: uuid("organizer_id")
      .notNull()
      .references(() => organizersTable.id),
    intentId: uuid("intent_id").references(() => eventTicketIntentTable.id),
    transactionType: ticketTransactionTypeEnum("transaction_type")
      .notNull()
      .default(TicketTransactionType.PAID),
    compGivenBy: uuid("comp_given_by").references(() => userTable.id),
    customerFirstName: text("customer_first_name").notNull(),
    customerLastName: text("customer_last_name"),
    customerEmail: text("customer_email").notNull(),
    promoId: uuid("promo_id").references(() => eventPromosTable.id),
    promoCode: text("promo_code"),
    stripeChargeId: text("stripe_charge_id"),
    saleReference: text("sale_reference").notNull(), // eg: BO_1, BO_2...
    transactionNumber: serial("transaction_number").notNull(), // eg: 1,2,3,4...
    receiptUrl: text("receipt_url"),
    transactionAmount: integer("transaction_amount").notNull(),
    platformFee: integer("platform_fee").notNull(),
    organizerShare: integer("organizer_share").notNull(),
    netTransactionAmount: integer("net_transaction_amount").notNull(),
    stripeFee: integer("stripe_fee").notNull(),
    currency: text("currency").notNull(),
    status: transactionStatusEnum("status").notNull().default(TransactionStatus.COMPLETED),
    refundAmount: integer("refund_amount").notNull().default(0),
    checkinStatus: ticketTransactionStatusEnum("checkin_status")
      .notNull()
      .default(TicketTransactionCheckinStatus.PENDING),
    checkinQuantity: integer("checkin_quantity").default(0).notNull(), // How many people have checked in
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table: any) => [
    index("event_ticket_transaction_event_id_idx").on(table.eventId),
    index("event_ticket_transaction_cart_id_idx").on(table.cartId),
    index("event_ticket_transaction_customer_id_idx").on(table.customerId),
    index("event_ticket_transaction_organizer_id_idx").on(table.organizerId),
    index("event_ticket_transaction_status_idx").on(table.status),
    uniqueIndex("event_ticket_transaction_number_idx").on(table.transactionNumber),
    uniqueIndex("event_ticket_transaction_intent_id_idx").on(table.intentId),
  ],
);

export const eventTicketTransactionRelations = relations(
  eventTicketTransactionTable,
  ({ one, many }) => ({
    event: one(eventsTable, {
      fields: [eventTicketTransactionTable.eventId],
      references: [eventsTable.id],
    }),
    cart: one(eventTicketCartTable, {
      fields: [eventTicketTransactionTable.cartId],
      references: [eventTicketCartTable.id],
    }),
    customer: one(userTable, {
      fields: [eventTicketTransactionTable.customerId],
      references: [userTable.id],
    }),
    organizer: one(organizersTable, {
      fields: [eventTicketTransactionTable.organizerId],
      references: [organizersTable.id],
    }),
    intent: one(eventTicketIntentTable, {
      fields: [eventTicketTransactionTable.intentId],
      references: [eventTicketIntentTable.id],
    }),
    checkins: many(eventCheckinsTable),
    refunds: many(eventTicketTransactionRefundTable),
  }),
);

export type EventTicketTransaction = typeof eventTicketTransactionTable.$inferSelect;
export type NewEventTicketTransaction = typeof eventTicketTransactionTable.$inferInsert;
export type UpdateEventTicketTransaction = Partial<NewEventTicketTransaction>;
