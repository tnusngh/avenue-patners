import { eventSchema } from "@/db/schema/event/index";
import { index, integer, timestamp, uuid } from "drizzle-orm/pg-core";
import {
  eventCheckinsItemsTable,
  eventsTable,
  eventTicketsTransactionsQrsTable,
  eventTicketTransactionTable,
  userTable,
} from "@/db/schema";
import { relations } from "drizzle-orm";

export const eventCheckinsTable = eventSchema.table(
  "event_checkins",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .references(() => eventsTable.id)
      .notNull(),
    transactionId: uuid("transaction_id")
      .references(() => eventTicketTransactionTable.id)
      .notNull(),
    customerId: uuid("customer_id").references(() => userTable.id),
    checkedInBy: uuid("checked_in_by")
      .references(() => userTable.id)
      .notNull(),
    checkinQuantity: integer("checkin_quantity").notNull(),
    qrId: uuid("qr_id").references(() => eventTicketsTransactionsQrsTable.id),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table: any) => [
    index("event_ticket_transactions_checkin_event_id_idx").on(table.eventId),
    index("event_ticket_transactions_checkin_transaction_id_idx").on(table.transactionId),
    index("event_ticket_transactions_checkin_customer_id_idx").on(table.customerId),
  ],
);

export type EventCheckin = typeof eventCheckinsTable.$inferSelect;
export type NewEventCheckin = typeof eventCheckinsTable.$inferInsert;
export type UpdateEventCheckin = Partial<NewEventCheckin>;

export const eventTicketTransactionsCheckinsRelations = relations(
  eventCheckinsTable,
  ({ one, many }) => ({
    event: one(eventsTable, {
      fields: [eventCheckinsTable.eventId],
      references: [eventsTable.id],
    }),
    transaction: one(eventTicketTransactionTable, {
      fields: [eventCheckinsTable.transactionId],
      references: [eventTicketTransactionTable.id],
    }),
    customer: one(userTable, {
      fields: [eventCheckinsTable.customerId],
      references: [userTable.id],
    }),
    checkedInBy: one(userTable, {
      fields: [eventCheckinsTable.checkedInBy],
      references: [userTable.id],
    }),
    items: many(eventCheckinsItemsTable),
  }),
);
