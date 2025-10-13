import {
  boolean,
  index,
  integer,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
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
import { eventTrackingLinksTable } from "./event_tracking_links.db";
import { eventTicketsTransactionsQrsTable } from "./event_tickets_transactions_qrs.db";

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
  ONLINE = "online", // when user buys ticket themselves
  MANUAL_SELL = "manual_sell", // when customer buys ticket in person
}

export enum TicketTransactionPaymentMethod {
  CASH = "cash",
  TAP_TO_PAY = "tap_to_pay",
  CARD = "card",
  COMP = "comp",
}

export const ticketTransactionTypeEnum = eventSchema.enum(
  "event_ticket_transaction_type",
  enumToPgEnum(TicketTransactionType),
);

export const ticketTransactionPaymentMethodEnum = eventSchema.enum(
  "event_ticket_transaction_payment_method",
  enumToPgEnum(TicketTransactionPaymentMethod),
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
    customerId: uuid("customer_id").references(() => userTable.id),
    organizerId: uuid("organizer_id")
      .notNull()
      .references(() => organizersTable.id),
    intentId: uuid("intent_id").references(() => eventTicketIntentTable.id),
    transactionType: ticketTransactionTypeEnum("transaction_type")
      .notNull()
      .default(TicketTransactionType.ONLINE),
    paymentMethod: ticketTransactionPaymentMethodEnum("payment_method")
      .notNull()
      .default(TicketTransactionPaymentMethod.CARD),
    manualSellSoldBy: uuid("manual_sell_sold_by").references(() => userTable.id),
    customerFirstName: text("customer_first_name").notNull(),
    customerLastName: text("customer_last_name"),
    customerEmail: text("customer_email"),
    promoId: uuid("promo_id").references(() => eventPromosTable.id),
    promoCode: text("promo_code"),
    stripeChargeId: text("stripe_charge_id"),
    saleReference: text("sale_reference").notNull(), // eg: BO_1, BO_2...
    cardLastFour: text("card_last_four"),
    transactionNumber: serial("transaction_number").notNull(), // eg: 1,2,3,4...
    receiptUrl: text("receipt_url"),
    transactionAmount: integer("transaction_amount").notNull(),
    platformFee: integer("platform_fee").notNull(),
    organizerShare: integer("organizer_share").notNull(),
    organizerShareWithoutPromo: integer("organizer_share_without_promo"),
    netTransactionAmount: integer("net_transaction_amount").notNull(),
    stripeFee: integer("stripe_fee").notNull(),
    currency: text("currency").notNull(),
    status: transactionStatusEnum("status").notNull().default(TransactionStatus.COMPLETED),
    refundAmount: integer("refund_amount").notNull().default(0),
    checkinStatus: ticketTransactionStatusEnum("checkin_status")
      .notNull()
      .default(TicketTransactionCheckinStatus.PENDING),
    checkinQuantity: integer("checkin_quantity").default(0).notNull(), // How many people have checked in
    isCheckinAllowed: boolean("is_checkin_allowed").default(true).notNull(),
    trackingLinkId: uuid("tracking_link_id").references(() => eventTrackingLinksTable.id),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedByUserAt: timestamp("deleted_by_user_at", { withTimezone: true }), // This will be used to delete the transaction by user only
  },
  (table: any) => [
    index("event_ticket_transaction_event_id_idx").on(table.eventId),
    index("event_ticket_transaction_cart_id_idx").on(table.cartId),
    index("event_ticket_transaction_customer_id_idx").on(table.customerId),
    index("event_ticket_transaction_organizer_id_idx").on(table.organizerId),
    index("event_ticket_transaction_status_idx").on(table.status),
    index("event_ticket_transaction_tracking_link_id_idx").on(table.trackingLinkId),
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
    promo: one(eventPromosTable, {
      fields: [eventTicketTransactionTable.promoId],
      references: [eventPromosTable.id],
    }),
    checkins: many(eventCheckinsTable),
    refunds: many(eventTicketTransactionRefundTable),
    qrs: many(eventTicketsTransactionsQrsTable),
  }),
);

export type EventTicketTransaction = typeof eventTicketTransactionTable.$inferSelect;
export type NewEventTicketTransaction = typeof eventTicketTransactionTable.$inferInsert;
export type UpdateEventTicketTransaction = Partial<NewEventTicketTransaction>;
