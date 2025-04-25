import { pgTable, uuid, timestamp } from "drizzle-orm/pg-core";
import { eventsTable } from "./events.db";
import { userTable } from "./users.db";
import { event_roles } from "./event_roles.db";

export const event_members = pgTable("event_members", {
  id: uuid("id").primaryKey().defaultRandom(),
  event_id: uuid("event_id")
    .notNull()
    .references(() => eventsTable.id),
  user_id: uuid("user_id")
    .notNull()
    .references(() => userTable.id),
  event_role_id: uuid("event_role_id")
    .notNull()
    .references(() => event_roles.id),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
