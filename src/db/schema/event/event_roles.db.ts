import { uuid, text, timestamp } from "drizzle-orm/pg-core";
import { eventsTable } from "./events.db";
import eventSchema from ".";

export const eventRolesTable = eventSchema.table("event_roles", {
  id: uuid("id").primaryKey().defaultRandom(),
  eventId: uuid("event_id")
    .notNull()
    .references(() => eventsTable.id),
  roleName: text("role_name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
