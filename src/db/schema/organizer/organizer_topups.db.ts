import { uuid, timestamp, index, text, integer } from "drizzle-orm/pg-core";
import { organizerSchema } from ".";
import { organizersTable } from "./organizers.db";
import { relations } from "drizzle-orm";
import { enumToPgEnum } from "@/lib";

export enum TopupStatus {
  PENDING = "pending",
  COMPLETED = "completed",
  FAILED = "failed",
}

export const topupStatusEnum = organizerSchema.enum("topup_status", enumToPgEnum(TopupStatus));

export const organizerTopupsTable = organizerSchema.table(
  "organizer_topups",
  {
    id: uuid("id").primaryKey().defaultRandom().notNull(),
    organizerId: uuid("organizer_id")
      .notNull()
      .references(() => organizersTable.id),

    // Amount details
    amount: integer("amount").notNull(), // Amount in cents
    currency: text("currency").notNull().default("USD"),

    // Stripe details
    stripeChargeId: text("stripe_charge_id"), // Charge ID from platform account
    stripeTransferId: text("stripe_transfer_id"), // Transfer ID to connected account
    stripePaymentMethodId: text("stripe_payment_method_id"), // Payment method used

    // Status and notes
    status: topupStatusEnum("status").notNull().default(TopupStatus.PENDING),
    note: text("note"), // Optional note from organizer
    errorMessage: text("error_message"), // Error message if failed

    // Timestamps
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table: any) => [
    index("organizer_topups_organizer_id_idx").on(table.organizerId),
    index("organizer_topups_status_idx").on(table.status),
    index("organizer_topups_created_at_idx").on(table.createdAt),
  ],
);

export const organizerTopupsRelations = relations(organizerTopupsTable, ({ one }) => ({
  organizer: one(organizersTable, {
    fields: [organizerTopupsTable.organizerId],
    references: [organizersTable.id],
  }),
}));

export type OrganizerTopup = typeof organizerTopupsTable.$inferSelect;
export type NewOrganizerTopup = typeof organizerTopupsTable.$inferInsert;
