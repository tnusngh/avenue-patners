import { pgTable, uuid, text, timestamp } from "drizzle-orm/pg-core";
import { eventsTable } from "./events.db";

export const event_roles = pgTable("event_roles", {
  id: uuid("id").primaryKey().defaultRandom(),
  event_id: uuid("event_id")
    .notNull()
    .references(() => eventsTable.id),
  name: text("name").notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
