import { uuid, timestamp, index } from "drizzle-orm/pg-core";
import { organizerSchema } from ".";
import { organizerRolesTable } from "./organizer_roles.db";
import { eventsTable } from "../event/events.db";
import { userTable } from "../user/users.db";
import { relations } from "drizzle-orm";
import { organizerMembersTable } from "./organizer_members.db";

export const organizerMembersEventsTable = organizerSchema.table(
  "organizer_members_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    organizerId: uuid("organizer_id").notNull(),
    memberId: uuid("member_id").references(() => organizerMembersTable.id),
    eventId: uuid("event_id"), // nullable: if null, applies to all events/tabs for organizer
    roleId: uuid("role_id")
      .notNull()
      .references(() => organizerRolesTable.id),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table: any) => [
    index("organizer_members_events_user_id_idx").on(table.userId),
    index("organizer_members_events_organizer_id_idx").on(table.organizerId),
    index("organizer_members_events_event_id_idx").on(table.eventId),
    index("organizer_members_events_member_id_idx").on(table.memberId),
  ],
);

export const organizerMembersEventsTableRelations = relations(
  organizerMembersEventsTable,
  ({ one }) => ({
    user: one(userTable, {
      fields: [organizerMembersEventsTable.userId],
      references: [userTable.id],
    }),
    role: one(organizerRolesTable, {
      fields: [organizerMembersEventsTable.roleId],
      references: [organizerRolesTable.id],
    }),
    event: one(eventsTable, {
      fields: [organizerMembersEventsTable.eventId],
      references: [eventsTable.id],
    }),
  }),
);

export type OrganizerMemberEvents = typeof organizerMembersEventsTable.$inferSelect;
export type NewOrganizerMemberEvents = typeof organizerMembersEventsTable.$inferInsert;
export type UpdateOrganizerMemberEvents = Partial<NewOrganizerMemberEvents>;
