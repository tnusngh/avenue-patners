import { index, integer, text, timestamp, uuid } from "drizzle-orm/pg-core";
import eventSchema from ".";
import { userTable } from "../user/users.db";
import { eventsTable } from "./events.db";
import { organizersTable } from "../user/organizers.db";
import { eventTicketsTable } from "./event_tickets.db";

export const eventTicketCartTable = eventSchema.table(
  "event_ticket_cart",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => userTable.id),
    eventId: uuid("event_id")
      .notNull()
      .references(() => eventsTable.id),
    organizerId: uuid("organizer_id")
      .notNull()
      .references(() => organizersTable.id),
    totalAmount: integer("total_amount").notNull(),
    currency: text("currency").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("event_ticket_cart_customer_id_idx").on(table.customerId),
    index("event_ticket_cart_event_id_idx").on(table.eventId),
    index("event_ticket_cart_organizer_id_idx").on(table.organizerId),
  ],
);

export const eventTicketCartItemsTable = eventSchema.table(
  "event_ticket_cart_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cartId: uuid("cart_id")
      .notNull()
      .references(() => eventTicketCartTable.id),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => eventTicketsTable.id),
    quantity: integer("quantity").notNull(),
    price: integer("price").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("event_ticket_cart_items_cart_id_idx").on(table.cartId),
    index("event_ticket_cart_items_ticket_id_idx").on(table.ticketId),
  ],
);

export type EventTicketCart = typeof eventTicketCartTable.$inferSelect;
export type NewEventTicketCart = typeof eventTicketCartTable.$inferInsert;
export type UpdateEventTicketCart = Partial<NewEventTicketCart>;

export type EventTicketCartItem = typeof eventTicketCartItemsTable.$inferSelect;
export type NewEventTicketCartItem = typeof eventTicketCartItemsTable.$inferInsert;
export type UpdateEventTicketCartItem = Partial<NewEventTicketCartItem>;
