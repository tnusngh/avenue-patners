import { pgTable, uuid, text, timestamp, boolean, integer } from "drizzle-orm/pg-core";
import { eventsTable } from "./events.db";

export const tickets = pgTable("tickets", {
  id: uuid("id").primaryKey().defaultRandom(),
  event_id: uuid("event_id")
    .notNull()
    .references(() => eventsTable.id),
  ticket_name: text("ticket_name").notNull(),
  ticket_quantity: integer("ticket_quantity").notNull(),
  ticket_price: integer("ticket_price").notNull(),
  ticket_start_date: timestamp("ticket_start_date", { withTimezone: true }).notNull(),
  ticket_end_date: timestamp("ticket_end_date", { withTimezone: true }).notNull(),
  min_count: integer("min_count").notNull(),
  max_count: integer("max_count").notNull(),
  ticket_description: text("ticket_description"),
  isActive: boolean("isActive").default(true).notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
