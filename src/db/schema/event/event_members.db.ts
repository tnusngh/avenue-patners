import { uuid, timestamp } from "drizzle-orm/pg-core";
import { userTable } from "../user/users.db";
import { eventsTable } from "./events.db";
import { eventRolesTable } from "./event_roles.db";
import eventSchema from ".";

export const eventMembersTable = eventSchema.table("event_members", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => userTable.id),
  eventId: uuid("event_id")
    .notNull()
    .references(() => eventsTable.id),
  roleId: uuid("role_id")
    .notNull()
    .references(() => eventRolesTable.id),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
