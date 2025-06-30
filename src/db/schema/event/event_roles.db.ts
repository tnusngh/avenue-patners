import { uuid, text, boolean, timestamp, index } from "drizzle-orm/pg-core";
import eventSchema from ".";

import { relations } from "drizzle-orm";

export const eventRolesTable = eventSchema.table(
  "event_roles",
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
  (table) => [
    // Indexes for common queries
    index("event_roles_organizer_id_idx").on(table.organizerId),
  ],
);

export const eventRolePermissionsTable = eventSchema.table(
  "event_role_permissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    roleId: uuid("role_id")
      .notNull()
      .references(() => eventRolesTable.id),
    permissionKey: text("permission_key").notNull(), // references permissions constants
    state: text("state").notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("event_role_permissions_role_id_idx").on(table.roleId),
    index("event_role_permissions_permission_key_idx").on(table.permissionKey),
  ],
);

export const eventRolesTableRelations = relations(eventRolesTable, ({ many }) => ({
  permissions: many(eventRolePermissionsTable),
}));

export const eventRolePermissionsTableRelations = relations(
  eventRolePermissionsTable,
  ({ one }) => ({
    role: one(eventRolesTable, {
      fields: [eventRolePermissionsTable.roleId],
      references: [eventRolesTable.id],
    }),
    // Optionally, you can add a relation to permissionsTable if you want
  }),
);

export type EventRole = typeof eventRolesTable.$inferSelect;
export type NewEventRole = typeof eventRolesTable.$inferInsert;
export type UpdateEventRole = Partial<NewEventRole>;

export type EventRolePermission = typeof eventRolePermissionsTable.$inferSelect;
export type NewEventRolePermission = typeof eventRolePermissionsTable.$inferInsert;
export type UpdateEventRolePermission = Partial<NewEventRolePermission>;
