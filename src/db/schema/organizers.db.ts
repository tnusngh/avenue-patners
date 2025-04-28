import { boolean, index, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { userTable } from "./users.db";

export const organizersTable = pgTable(
  "organizers",
  {
    id: uuid("id").primaryKey().defaultRandom().notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => userTable.id),
    organizerName: text("organizer_name").notNull(),
    stripeAccountId: text("stripe_account_id").notNull(),
    organizerProfileImage: text("organizer_profile_image"),
    organizerCoverImage: text("organizer_cover_image"),
    organizerBio: text("organizer_bio"),
    organizerEmail: text("organizer_email").notNull(),
    organizerPhone: text("organizer_phone"), // TODO: make this not null
    organizerSlug: text("organizer_slug").unique().notNull(),
    organizerWebsite: text("organizer_website"),
    isStripeOnboarded: boolean("is_stripe_onboarded").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => {
    return {
      idIdx: index("organizers_id_idx").on(table.id),
      userIdIdx: index("organizers_user_id_idx").on(table.userId),
      slugIdx: uniqueIndex("organizers_slug_idx").on(table.organizerSlug),
    };
  },
);

export type Organizer = typeof organizersTable.$inferSelect;
export type NewOrganizer = typeof organizersTable.$inferInsert;
