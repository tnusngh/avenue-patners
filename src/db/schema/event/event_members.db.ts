import { uuid, boolean, timestamp, index } from "drizzle-orm/pg-core";
import eventSchema from ".";
import { organizerRolesTable } from "./event_roles.db";
import { eventsTable } from "./events.db";
import { userTable } from "../user/users.db";
import { relations } from "drizzle-orm";

export const eventMembersTable = eventSchema.table(
  "event_members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    organizerId: uuid("organizer_id").notNull(),
    eventId: uuid("event_id"), // nullable: if null, applies to all events/tabs for organizer
    roleId: uuid("role_id")
      .notNull()
      .references(() => organizerRolesTable.id),
    isActive: boolean("is_active").default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("event_members_user_id_idx").on(table.userId),
    index("event_members_organizer_id_idx").on(table.organizerId),
    index("event_members_event_id_idx").on(table.eventId),
  ],
);

export const eventMembersTableRelations = relations(eventMembersTable, ({ one }) => ({
  user: one(userTable, {
    fields: [eventMembersTable.userId],
    references: [userTable.id],
  }),
  role: one(organizerRolesTable, {
    fields: [eventMembersTable.roleId],
    references: [organizerRolesTable.id],
  }),
  event: one(eventsTable, {
    fields: [eventMembersTable.eventId],
    references: [eventsTable.id],
  }),
}));

export type EventMember = typeof eventMembersTable.$inferSelect;
export type NewEventMember = typeof eventMembersTable.$inferInsert;
export type UpdateEventMember = Partial<NewEventMember>;
