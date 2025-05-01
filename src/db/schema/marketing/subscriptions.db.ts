import { uuid, text, timestamp } from "drizzle-orm/pg-core";
import marketingSchema from ".";

export const subscriptions = marketingSchema.table("subscriptions", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
