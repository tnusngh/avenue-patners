import { boolean, index, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { userTable } from "./users.db";
import userSchema from ".";

export const organizersTable = userSchema.table(
  "organizers",
  {
    id: uuid("id").primaryKey().defaultRandom().notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => userTable.id),
    name: text("name").notNull(),
    stripeAccountId: text("stripe_account_id").notNull(),
    profileImage: text("profile_image"),
    coverImage: text("cover_image"),
    bio: text("bio"),
    email: text("email").notNull(),
    phone: text("phone"), // TODO: make this not null
    slug: text("slug").unique().notNull(),
    website: text("website"),
    isStripeOnboarded: boolean("is_stripe_onboarded").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("organizers_id_idx").on(table.id),
    index("organizers_user_id_idx").on(table.userId),
    uniqueIndex("organizers_slug_idx").on(table.slug),
  ],
);

export type Organizer = typeof organizersTable.$inferSelect;
export type NewOrganizer = typeof organizersTable.$inferInsert;
