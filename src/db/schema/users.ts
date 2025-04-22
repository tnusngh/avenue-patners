import { pgTable, uuid, text, boolean, timestamp } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),

  // only this is required & non-null
  phone_number: text("phone_number").notNull(),

  first_name: text("first_name"),
  last_name: text("last_name"),
  email: text("email"),

  isShowInAttendees: boolean("isShowInAttendees").notNull().default(true),

  user_profile_image: text("user_profile_image"),
  stripe_customer_id: text("stripe_customer_id"),

  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
