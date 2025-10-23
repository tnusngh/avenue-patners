import {
  boolean,
  index,
  integer,
  jsonb,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { countryTable, organizerSocialsTable, userTable } from "@/db/schema";
import { organizerSchema } from "@/db/schema/organizer/index";
import { relations } from "drizzle-orm";

export interface OrganizerStats {
  totalPayoutBalanceAmount?: number;
  totalPayoutPendingAmount?: number;
  totalPayoutPaidAmount?: number;
  totalRevenueAmount?: number;
  totalTicketsSold?: number;
  totalSaleAmount?: number;
  totalRefundAmount?: number;
  platformBalance?: number; // Balance held on platform for payroll (from topups)
}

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
    email: text("email").unique(),
    phone: text("phone"),
    slug: text("slug").unique().notNull(),
    website: text("website"),
    isStripeOnboarded: boolean("is_stripe_onboarded").notNull().default(false),
    country: uuid("country")
      .references(() => countryTable.id)
      .notNull(),
    currency: text("currency").default("USD").notNull(),
    platformFeePercentage: integer("platform_fee_percentage").default(9).notNull(),
    platformFeePerTicket: integer("platform_fee_per_ticket").default(89).notNull(),
    stats: jsonb("stats")
      .notNull()
      .default({
        totalPayoutBalanceAmount: 0,
        totalPayoutPendingAmount: 0,
        totalPayoutPaidAmount: 0,
        totalRevenueAmount: 0,
        totalSaleAmount: 0,
        totalRefundAmount: 0,
        totalTicketsSold: 0,
      })
      .$type<OrganizerStats>()
      .notNull(),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table: any) => [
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
