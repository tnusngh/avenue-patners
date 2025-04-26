import { pgTable, uuid, timestamp } from "drizzle-orm/pg-core";
import { userTable } from "./users.db";
import { eventsTable } from "./event/events.db";

export const savedTable = pgTable("saved", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => userTable.id),
  eventId: uuid("event_id")
    .notNull()
    .references(() => eventsTable.id),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
