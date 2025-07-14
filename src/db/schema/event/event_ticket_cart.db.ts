import { index, integer, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { eventSchema } from ".";
import { userTable } from "../user/users.db";
import { eventsTable } from "./events.db";
import { organizersTable } from "../organizer/organizers.db";
import { eventTicketsTable } from "./event_tickets.db";
import { relations } from "drizzle-orm";
import { enumToPgEnum } from "../../../lib";

export enum CartStatus {
  PENDING = "pending",
  PURCHASED = "purchased",
}

export const cartStatus = eventSchema.enum("cart_status", enumToPgEnum(CartStatus));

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
    status: cartStatus("status").default(CartStatus.PENDING).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table: any) => [
    index("event_ticket_cart_customer_id_idx").on(table.customerId),
    index("event_ticket_cart_event_id_idx").on(table.eventId),
    index("event_ticket_cart_organizer_id_idx").on(table.organizerId),
    index("event_ticket_cart_status_idx").on(table.status),
  ],
);

export const eventTicketCartRelations = relations(eventTicketCartTable, ({ one, many }) => ({
  customer: one(userTable, {
    fields: [eventTicketCartTable.customerId],
    references: [userTable.id],
  }),
  event: one(eventsTable, {
    fields: [eventTicketCartTable.eventId],
    references: [eventsTable.id],
  }),
  organizer: one(organizersTable, {
    fields: [eventTicketCartTable.organizerId],
    references: [organizersTable.id],
  }),
  items: many(eventTicketCartItemsTable),
}));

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
    price: integer("price").notNull(), // this is the price at the time of purchase
    name: text("name").notNull(), // this is the name at the time of purchase
    description: text("description"), // this is the description at time of purchase
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table: any) => [
    index("event_ticket_cart_items_cart_id_idx").on(table.cartId),
    index("event_ticket_cart_items_ticket_id_idx").on(table.ticketId),
    index("event_ticket_cart_items_cart_id_ticket_id_idx").on(table.ticketId, table.cartId), // This index is used by checkin items
  ],
);

export const eventTicketCartItemsRelations = relations(
  eventTicketCartItemsTable,
  ({ one, many }) => ({
    cart: one(eventTicketCartTable, {
      fields: [eventTicketCartItemsTable.cartId],
      references: [eventTicketCartTable.id],
    }),
    ticket: one(eventTicketsTable, {
      fields: [eventTicketCartItemsTable.ticketId],
      references: [eventTicketsTable.id],
    }),
    items: many(eventTicketCartItemsTable),
  }),
);

export type EventTicketCart = typeof eventTicketCartTable.$inferSelect;
export type NewEventTicketCart = typeof eventTicketCartTable.$inferInsert;
export type UpdateEventTicketCart = Partial<NewEventTicketCart>;

export type EventTicketCartItem = typeof eventTicketCartItemsTable.$inferSelect;
export type NewEventTicketCartItem = typeof eventTicketCartItemsTable.$inferInsert;
export type UpdateEventTicketCartItem = Partial<NewEventTicketCartItem>;
