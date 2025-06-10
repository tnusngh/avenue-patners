import { boolean, index, integer, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { organizerSocialsTable, userTable } from "@/db/schema";
import organizerSchema from "@/db/schema/organizer/index";
import { relations } from "drizzle-orm";

export const organizersTable = organizerSchema.table(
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
    totalPayoutBalanceAmount: integer("total_payout_balance_amount").default(0).notNull(),
    totalPayoutPendingAmount: integer("total_payout_pending_amount").default(0).notNull(),
    totalPayoutPaidAmount: integer("total_payout_paid_amount").default(0).notNull(),
    totalRevenueAmount: integer("total_revenue_amount").default(0).notNull(),
    totalSaleAmount: integer("total_transaction_amount").default(0).notNull(),
    totalRefundAmount: integer("total_refund_amount").default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("organizers_id_idx").on(table.id),
    index("organizers_user_id_idx").on(table.userId),
    uniqueIndex("organizers_slug_idx").on(table.slug),
  ],
);

export const organizerRelations = relations(organizersTable, ({ many }) => ({
  socials: many(organizerSocialsTable),
}));

export type Organizer = typeof organizersTable.$inferSelect;
export type NewOrganizer = typeof organizersTable.$inferInsert;
export type UpdateOrganizer = Partial<NewOrganizer>;
