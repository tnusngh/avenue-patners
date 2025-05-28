import { timestamp, uuid } from "drizzle-orm/pg-core";
import userSchema from ".";
import { eventsTable } from "@/db/schema";
import { userTable } from "./users.db";
import { relations } from "drizzle-orm";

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

export const userSavedEventsRelations = relations(userSavedEventsTable, ({ one }) => ({
  user: one(userTable, {
    fields: [userSavedEventsTable.userId],
    references: [userTable.id],
  }),
  event: one(eventsTable, {
    fields: [userSavedEventsTable.eventId],
    references: [eventsTable.id],
  }),
}));

export type UserSavedEvents = typeof userSavedEventsTable.$inferSelect;
export type UserSavedEventsInsert = typeof userSavedEventsTable.$inferInsert;
export type UserSavedEventsUpdate = Partial<typeof userSavedEventsTable>;
