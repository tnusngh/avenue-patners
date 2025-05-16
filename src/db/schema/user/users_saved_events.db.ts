import { timestamp, uuid } from "drizzle-orm/pg-core";
import userSchema from ".";
import { eventsTable } from "../event/events.db";
import { userTable } from "./users.db";

export const userSavedEventsTable = userSchema.table("user_saved_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => userTable.id),
  eventId: uuid("event_id")
    .notNull()
    .references(() => eventsTable.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  deletedAt: timestamp("deleted_at"),
});

export type UserSavedEvents = typeof userSavedEventsTable.$inferSelect;
export type UserSavedEventsInsert = typeof userSavedEventsTable.$inferInsert;
export type UserSavedEventsUpdate = Partial<typeof userSavedEventsTable>;
