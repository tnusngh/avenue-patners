import { uuid, text, boolean, timestamp, index } from "drizzle-orm/pg-core";
import { organizerSchema } from ".";
import { relations } from "drizzle-orm";
import { organizerMembersTable } from "./organizer_members.db";
import { enumToPgEnum } from "@/lib";
import { PermissionKey } from "@/constants/permissions";

export const permissionKeyEnum = organizerSchema.enum(
  "permission_key",
  enumToPgEnum(PermissionKey),
);

export const organizerRolesTable = organizerSchema.table(
  "organizer_roles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizerId: uuid("organizer_id").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    isDefault: boolean("is_default").default(false),
    state: text("state").notNull().default("active"),
    supportsEventLevel: boolean("supports_event_level").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table: any) => [index("organizer_roles_organizer_id_idx").on(table.organizerId)],
);

export const organizerRolePermissionsTable = organizerSchema.table(
  "organizer_role_permissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    roleId: uuid("role_id")
      .notNull()
      .references(() => organizerRolesTable.id),
    permissionKey: permissionKeyEnum("permission_key").notNull(),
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
  members: many(organizerMembersTable),
}));

export const organizerRolePermissionsTableRelations = relations(
  organizerRolePermissionsTable,
  ({ one }) => ({
    role: one(organizerRolesTable, {
      fields: [organizerRolePermissionsTable.roleId],
      references: [organizerRolesTable.id],
    }),
  }),
);

export type OrganizerRole = typeof organizerRolesTable.$inferSelect;
export type NewOrganizerRole = typeof organizerRolesTable.$inferInsert;
export type UpdateOrganizerRole = Partial<NewOrganizerRole>;
