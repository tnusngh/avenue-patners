import { uuid, text, boolean, timestamp, uniqueIndex, index } from "drizzle-orm/pg-core";
import userSchema from ".";
import { enumToPgEnum } from "@/lib";
import { relations } from "drizzle-orm";
import { organizerMembersEventsTable } from "../organizer/organizer_members_events.db";

export enum UserRole {
  SUPER_ADMIN = "super_admin",
  USER = "user",
}

export const userRoleEnum = userSchema.enum("user_role", enumToPgEnum(UserRole));

export const userTable = userSchema.table(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),

    // only this is required & non-null
    phoneNumber: text("phone_number").notNull().unique(),
    isVerified: boolean("is_verified").notNull().default(false),

    firstName: text("first_name"),
    lastName: text("last_name"),
    email: text("email"),

    isShowInAttendees: boolean("is_show_in_attendees").notNull().default(true),

    avatarUrl: text("avatar_url"),
    stripeCustomerId: text("stripe_customer_id"),

    role: userRoleEnum("role").notNull().default(UserRole.USER),

    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true, mode: "date" }),
  },
  (table) => [
    uniqueIndex("phone_number_idx").on(table.phoneNumber),
    index("deleted_at_idx").on(table.deletedAt),
  ],
);

export const userTableRelations = relations(userTable, ({ many }) => ({
  organizerMembers: many(organizerMembersEventsTable),
}));

export type User = typeof userTable.$inferSelect;
export type NewUser = typeof userTable.$inferInsert;
