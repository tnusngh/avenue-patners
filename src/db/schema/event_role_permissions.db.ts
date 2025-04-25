import { pgTable, uuid, timestamp } from "drizzle-orm/pg-core";
import { eventRolesTable } from "./event_roles.db";
import { permissions } from "./permissions.db";

export const event_role_permissions = pgTable("event_role_permissions", {
  id: uuid("id").primaryKey().defaultRandom(),
  event_role_id: uuid("event_role_id")
    .notNull()
    .references(() => eventRolesTable.id),
  permission_id: uuid("permission_id")
    .notNull()
    .references(() => permissions.id),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
