import { boolean, index, integer, timestamp, uuid } from "drizzle-orm/pg-core";
import { eventSchema } from ".";
import { eventTicketTransactionTable } from "./event_tickets_transactions.db";
import { userTable } from "../user/users.db";
import { eventTicketsTable } from "./event_tickets.db";
import { eventTicketCartItemsTable } from "./event_ticket_cart.db";
import { relations } from "drizzle-orm";

export const eventTicketsTransactionsQrsTable = eventSchema.table(
  "event_tickets_transactions_qrs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    transactionId: uuid("transaction_id")
      .notNull()
      .references(() => eventTicketTransactionTable.id),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => eventTicketsTable.id),
    cartItemId: uuid("cart_item_id")
      .notNull()
      .references(() => eventTicketCartItemsTable.id),
    ticketQuantity: integer("ticket_quantity").notNull(),
    isCheckedIn: boolean("is_checked_in").notNull().default(false),
    isAllowedToCheckin: boolean("is_allowed_to_checkin").notNull().default(true),
    checkedInBy: uuid("checked_in_by").references(() => userTable.id),
    index: integer("index").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("event_tickets_transactions_qrs_transaction_id_idx").on(table.transactionId),
    index("event_tickets_transactions_qrs_ticket_id_idx").on(table.ticketId),
    index("event_tickets_transactions_qrs_cart_item_id_idx").on(table.cartItemId),
    index("event_tickets_transactions_qrs_checked_in_by_idx").on(table.checkedInBy),
    index("event_tickets_transactions_qrs_is_checked_in_idx").on(table.isCheckedIn),
  ],
);

export const eventTicketsTransactionsQrsRelations = relations(
  eventTicketsTransactionsQrsTable,
  ({ one }) => ({
    transaction: one(eventTicketTransactionTable, {
      fields: [eventTicketsTransactionsQrsTable.transactionId],
      references: [eventTicketTransactionTable.id],
    }),
    ticket: one(eventTicketsTable, {
      fields: [eventTicketsTransactionsQrsTable.ticketId],
      references: [eventTicketsTable.id],
    }),
    cartItem: one(eventTicketCartItemsTable, {
      fields: [eventTicketsTransactionsQrsTable.cartItemId],
      references: [eventTicketCartItemsTable.id],
    }),
    checkedInBy: one(userTable, {
      fields: [eventTicketsTransactionsQrsTable.checkedInBy],
      references: [userTable.id],
    }),
  }),
);

export type EventTicketsTransactionsQrs = typeof eventTicketsTransactionsQrsTable.$inferSelect;
export type NewEventTicketsTransactionsQrs = typeof eventTicketsTransactionsQrsTable.$inferInsert;
export type UpdateEventTicketsTransactionsQrs = Partial<NewEventTicketsTransactionsQrs>;
