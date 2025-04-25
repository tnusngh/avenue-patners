import { pgTable, uuid, timestamp } from "drizzle-orm/pg-core";
import { userTable } from "./users.db";
import { eventsTable } from "./events.db";

export const saved = pgTable("saved", {
  id: uuid("id").primaryKey().defaultRandom(),
  user_id: uuid("user_id")
    .notNull()
    .references(() => userTable.id),
  event_id: uuid("event_id")
    .notNull()
    .references(() => eventsTable.id),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
