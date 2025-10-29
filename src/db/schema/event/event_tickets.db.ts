import { uuid, text, timestamp, boolean, integer, index } from "drizzle-orm/pg-core";
import { eventsTable } from "./events.db";
import { eventSchema } from ".";
import { relations } from "drizzle-orm";

export const eventTicketsTable = eventSchema.table(
  "event_tickets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => eventsTable.id),
    name: text("name"),
    quantity: integer("quantity"),
    soldQuantity: integer("sold_quantity").default(0),
    price: integer("price"),
    startDate: timestamp("start_date", { withTimezone: true }),
    endDate: timestamp("end_date", { withTimezone: true }),
    isDefaultDate: boolean("is_default_date").default(false),
    minPurchasePower: integer("min_purchase_power"),
    maxPurchasePower: integer("max_purchase_power"),
    description: text("description"),
    isActive: boolean("is_active").default(true),
    isPublic: boolean("is_public").default(true),
    password: text("password"),
    order: integer("order").default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table: any) => [
    index("event_ticket_event_id_idx").on(table.eventId),
    index("event_ticket_created_at_idx").on(table.createdAt),
    index("event_ticket_is_active_idx").on(table.isActive),
    index("event_ticket_deleted_at_idx").on(table.deletedAt),
  ],
);

export const eventTicketsRelations = relations(eventTicketsTable, ({ one }) => ({
  event: one(eventsTable, {
    fields: [eventTicketsTable.eventId],
    references: [eventsTable.id],
  }),
}));

export type EventTicket = typeof eventTicketsTable.$inferSelect;
export type NewEventTicket = typeof eventTicketsTable.$inferInsert;
export type UpdateEventTicket = Partial<NewEventTicket>;
