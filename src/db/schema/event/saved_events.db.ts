import { uuid, timestamp } from "drizzle-orm/pg-core";
import { userTable } from "../user/users.db";
import { eventsTable } from "./events.db";
import eventSchema from ".";

export const savedEventsTable = eventSchema.table("saved_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => userTable.id),
  eventId: uuid("event_id")
    .notNull()
    .references(() => eventsTable.id),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export type SavedEvent = typeof savedEventsTable.$inferSelect;
export type NewSavedEvent = typeof savedEventsTable.$inferInsert;
