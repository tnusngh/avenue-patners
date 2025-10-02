import { eventSchema } from "@/db/schema/event/index";
import { index, integer, timestamp, uuid } from "drizzle-orm/pg-core";
import {
  eventCheckinsTable,
  eventTicketCartItemsTable,
  eventTicketsTable,
  eventTicketsTransactionsQrsTable,
} from "@/db/schema";
import { relations } from "drizzle-orm";

/**
 * We'll use cart item to get exact details on which the user bought these tickets
 */

export const eventCheckinsItemsTable = eventSchema.table(
  "event_checkins_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ticketId: uuid("ticket_id")
      .references(() => eventTicketsTable.id)
      .notNull(),
    cartItemId: uuid("cart_item_id")
      .references(() => eventTicketCartItemsTable.id)
      .notNull(),
    checkinId: uuid("checkin_id")
      .references(() => eventCheckinsTable.id)
      .notNull(),
    checkinQuantity: integer("checkin_quantity").notNull(),
    qrId: uuid("qr_id").references(() => eventTicketsTransactionsQrsTable.id),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table: any) => [
    index("event_checkins_items_ticket_id_idx").on(table.ticketId),
    index("event_checkins_items_cart_item_id_idx").on(table.cartItemId),
    index("event_checkins_items_checkin_id_idx").on(table.checkinId),
  ],
);

export type EventCheckinsItem = typeof eventCheckinsItemsTable.$inferSelect;
export type NewEventCheckinsItem = typeof eventCheckinsItemsTable.$inferInsert;
export type UpdateEventCheckinsItem = Partial<NewEventCheckinsItem>;

export const eventCheckinsItemsRelations = relations(eventCheckinsItemsTable, ({ one }) => ({
  cartItem: one(eventTicketCartItemsTable, {
    fields: [eventCheckinsItemsTable.cartItemId],
    references: [eventTicketCartItemsTable.id],
  }),
  ticket: one(eventTicketsTable, {
    fields: [eventCheckinsItemsTable.ticketId],
    references: [eventTicketsTable.id],
  }),
  checkin: one(eventCheckinsTable, {
    fields: [eventCheckinsItemsTable.checkinId],
    references: [eventCheckinsTable.id],
  }),
}));
