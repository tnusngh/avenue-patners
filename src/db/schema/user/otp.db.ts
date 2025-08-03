import { text, timestamp, uuid } from "drizzle-orm/pg-core";
import userSchema from ".";
import { userTable } from "./users.db";
import { enumToPgEnum } from "../../../lib";
import { relations } from "drizzle-orm";

export enum OTPReason {
  LOGIN = "login",
}

export const otpReasonEnum = userSchema.enum("reason", enumToPgEnum(OTPReason));

export const otpTable = userSchema.table("otp", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => userTable.id),
  otp: text("otp").notNull(),
  reason: otpReasonEnum("reason").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const otpTableRelations = relations(otpTable, ({ one }) => ({
  user: one(userTable, {
    fields: [otpTable.userId],
    references: [userTable.id],
  }),
}));
