import { uuid, boolean, timestamp, index } from "drizzle-orm/pg-core";
import { organizerSchema } from ".";
import { organizerRolesTable } from "./organizer_roles.db";
import { eventsTable } from "../event/events.db";
import { userTable } from "../user/users.db";
import { relations } from "drizzle-orm";

export const organizerMembersTable = organizerSchema.table(
  "organizer_members",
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
  (table: any) => [
    index("organizer_members_user_id_idx").on(table.userId),
    index("organizer_members_organizer_id_idx").on(table.organizerId),
    index("organizer_members_event_id_idx").on(table.eventId),
  ],
);

export const organizerMembersTableRelations = relations(organizerMembersTable, ({ one }) => ({
  user: one(userTable, {
    fields: [organizerMembersTable.userId],
    references: [userTable.id],
  }),
  role: one(organizerRolesTable, {
    fields: [organizerMembersTable.roleId],
    references: [organizerRolesTable.id],
  }),
  event: one(eventsTable, {
    fields: [organizerMembersTable.eventId],
    references: [eventsTable.id],
  }),
}));

export type OrganizerMember = typeof organizerMembersTable.$inferSelect;
export type NewOrganizerMember = typeof organizerMembersTable.$inferInsert;
export type UpdateOrganizerMember = Partial<NewOrganizerMember>;
