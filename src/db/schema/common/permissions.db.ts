import { index, text, timestamp, uuid } from "drizzle-orm/pg-core";
import commonSchema from ".";


export const permissionsTable = commonSchema.table(
  "permissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    key: text("key").notNull().unique(),
    label: text("label").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    // Add index if you expect to query by key
    index("permissions_key_idx").on(table.key),
  ],
);

// Permission type now in constants/permissions.ts
export type NewPermission = typeof permissionsTable.$inferInsert;
