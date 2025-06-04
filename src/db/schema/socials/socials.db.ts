import { uuid, text, timestamp } from "drizzle-orm/pg-core";
import { organizersTable } from "../organizer/organizers.db";
import socialsSchema from ".";

export const socialsTable = socialsSchema.table("organizer_socials", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizerId: uuid("organizer_id")
    .notNull()
    .references(() => organizersTable.id),
  name: text("name").notNull(),
  link: text("link").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
});
