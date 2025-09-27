import { uuid, timestamp, index, text, boolean, jsonb } from "drizzle-orm/pg-core";
import { organizerSchema } from ".";
import { organizerRolesTable } from "./organizer_roles.db";
import { userTable } from "../user/users.db";
import { relations } from "drizzle-orm";
import { countryTable } from "@/db/schema";

export interface MemberStats {
  totalPayoutPaidAmount?: number;
  // Payroll-specific fields
  payrollType?: "custom"; // Default payroll type for manual processing
  isPayrollEnabled?: boolean; // Simple on/off toggle
  lastPayrollAmount?: number; // Track last payment amount
  lastPayrollDate?: Date; // Track last payment date
}

export const organizerMembersTable = organizerSchema.table(
  "organizer_members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    organizerId: uuid("organizer_id").notNull(),
    roleId: uuid("role_id").references(() => organizerRolesTable.id),
    firstName: text("first_name"),
    lastName: text("last_name"),
    description: text("description"),
    email: text("email"),
    phone: text("phone").notNull(),
    stripeAccountId: text("stripe_account_id"),
    isStripeOnboarded: boolean("is_stripe_onboarded").default(false),
    isActive: boolean("is_active").notNull().default(true), // in case you want to deactivate/archive/pause a member
    country: uuid("country").references(() => countryTable.id),
    currency: text("currency").default("USD"),
    stats: jsonb("stats")
      .notNull()
      .default({
        totalPayoutPaidAmount: 0,
        payrollType: "custom",
        isPayrollEnabled: false, // Only enable payroll when explicitly added via payroll API
      })
      .$type<MemberStats>()
      .notNull(),
    lastPayoutDate: timestamp("last_payout_date", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table: any) => [
    index("organizer_members_user_id_idx").on(table.userId),
    index("organizer_members_organizer_id_idx").on(table.organizerId),
  ],
);

export const organizerMembersTableRelations = relations(organizerMembersTable, ({ one }) => ({
  user: one(userTable, {
    fields: [organizerMembersTable.userId],
    references: [userTable.id],
  }),
  role: one(organizerRolesTable, {
    fields: [organizerMembersTable.roleId],
    references: [organizerRolesTable.id],
  }),
}));

export type OrganizerMember = typeof organizerMembersTable.$inferSelect;
export type NewOrganizerMember = typeof organizerMembersTable.$inferInsert;
export type UpdateOrganizerMember = Partial<NewOrganizerMember>;
