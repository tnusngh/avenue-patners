import { index, integer, timestamp, uuid } from "drizzle-orm/pg-core";
import paymentsSchema from ".";
import { eventTicketsTable } from "../event/event_tickets.db";
import { eventTicketIntentTable } from "./event_ticket_intent.db";

export const eventTicketIntentItemsTable = paymentsSchema.table(
  "event_ticket_intent_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    intentId: uuid("intent_id")
      .notNull()
      .references(() => eventTicketIntentTable.id),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => eventTicketsTable.id),
    ticketQuantity: integer("ticket_quantity").notNull(),
    ticketPrice: integer("ticket_price").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("event_ticket_intent_items_intent_id_idx").on(table.intentId),
    index("event_ticket_intent_items_ticket_id_idx").on(table.ticketId),
  ],
);

export type NewEventTicketIntentItem = typeof eventTicketIntentItemsTable.$inferInsert;
export type UpdateEventTicketIntentItem = Partial<NewEventTicketIntentItem>;
