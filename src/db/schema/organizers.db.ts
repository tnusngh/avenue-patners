import { pgTable, uuid, text, timestamp } from "drizzle-orm/pg-core";
import { userTable } from "./users.db";

export const organizers = pgTable("organizers", {
  id: uuid("id").primaryKey().defaultRandom(),
  user_id: uuid("user_id")
    .notNull()
    .references(() => userTable.id),
  organizer_name: text("organizer_name").notNull(),
  stripe_account_id: text("stripe_account_id"),
  organizer_profile_image: text("organizer_profile_image"),
  organizer_cover_image: text("organizer_cover_image"),
  organizer_bio: text("organizer_bio"),
  organizer_email: text("organizer_email"),
  organizer_phone: text("organizer_phone"),
  organizer_slug: text("organizer_slug"),
  organizer_website: text("organizer_website"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type Organizer = typeof organizers.$inferSelect;
export type NewOrganizer = typeof organizers.$inferInsert;
