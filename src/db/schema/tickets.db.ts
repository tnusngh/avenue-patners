import { pgTable, uuid, text, timestamp, boolean, integer } from "drizzle-orm/pg-core";
import { eventsTable } from "./event/events.db";

export const ticketsTable = pgTable("tickets", {
  id: uuid("id").primaryKey().defaultRandom(),
  eventId: uuid("event_id")
    .notNull()
    .references(() => eventsTable.id),
  ticketName: text("ticket_name").notNull(),
  ticketQuantity: integer("ticket_quantity").notNull(),
  ticketPrice: integer("ticket_price").notNull(),
  ticketStartDate: timestamp("ticket_start_date", { withTimezone: true }).notNull(),
  ticketEndDate: timestamp("ticket_end_date", { withTimezone: true }).notNull(),
  minCount: integer("min_count").notNull(),
  maxCount: integer("max_count").notNull(),
  ticketDescription: text("ticket_description"),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
