import { pgTable, uuid, timestamp } from "drizzle-orm/pg-core";
import { eventRolesTable } from "./event_roles.db";
import { permissionsTable } from "../permissions.db";

export const eventRolePermissionsTable = pgTable("event_role_permissions", {
  id: uuid("id").primaryKey().defaultRandom(),
  eventRoleId: uuid("event_role_id")
    .notNull()
    .references(() => eventRolesTable.id),
  permissionId: uuid("permission_id")
    .notNull()
    .references(() => permissionsTable.id),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
