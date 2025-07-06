import { uuid, text, boolean, timestamp, index } from "drizzle-orm/pg-core";
import { eventSchema } from ".";

import { relations } from "drizzle-orm";

export const organizerRolesTable = eventSchema.table(
  "organizer_roles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizerId: uuid("organizer_id").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    isDefault: boolean("is_default").default(false),
    state: text("state").notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table: any) => [
    // Indexes for common queries
    index("organizer_roles_organizer_id_idx").on(table.organizerId),
  ],
);

export const organizerRolePermissionsTable = eventSchema.table(
  "organizer_role_permissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    roleId: uuid("role_id")
      .notNull()
      .references(() => organizerRolesTable.id),
    permissionKey: text("permission_key").notNull(), // references permissions constants
    state: text("state").notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table: any) => [
    index("organizer_role_permissions_role_id_idx").on(table.roleId),
    index("organizer_role_permissions_permission_key_idx").on(table.permissionKey),
  ],
);

export const organizerRolesTableRelations = relations(organizerRolesTable, ({ many }) => ({
  permissions: many(organizerRolePermissionsTable),
}));

export const organizerRolePermissionsTableRelations = relations(
  organizerRolePermissionsTable,
  ({ one }) => ({
    role: one(organizerRolesTable, {
      fields: [organizerRolePermissionsTable.roleId],
      references: [organizerRolesTable.id],
    }),
    // Optionally, you can add a relation to permissionsTable if you want
  }),
);

export type OrganizerRole = typeof organizerRolesTable.$inferSelect;
export type NewOrganizerRole = typeof organizerRolesTable.$inferInsert;
export type UpdateOrganizerRole = Partial<NewOrganizerRole>;

export type OrganizerRolePermission = typeof organizerRolePermissionsTable.$inferSelect;
export type NewOrganizerRolePermission = typeof organizerRolePermissionsTable.$inferInsert;
export type UpdateOrganizerRolePermission = Partial<NewOrganizerRolePermission>;
