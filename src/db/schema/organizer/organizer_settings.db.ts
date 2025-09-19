import { uuid, timestamp, index } from "drizzle-orm/pg-core";
import { organizersTable } from "@/db/schema";
import { organizerSchema } from "@/db/schema/organizer/index";
import { relations } from "drizzle-orm";
import { enumToPgEnum } from "@/lib";

export enum PayoutScheduleType {
  DAILY = "daily",
  MANUAL = "manual",
}

export const payoutScheduleTypeEnum = organizerSchema.enum(
    "payout_schedule_type",
    enumToPgEnum(PayoutScheduleType),
  );

export const organizerSettingsTable = organizerSchema.table(
  "organizer_settings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizerId: uuid("organizer_id")
      .notNull()
      .references(() => organizersTable.id),
    payoutSchedule: payoutScheduleTypeEnum("payout_schedule")
      .notNull()
      .default(PayoutScheduleType.DAILY),    
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
  },
  (table: any) => [index("organizer_settings_organizer_id_idx").on(table.organizerId)],
);

export const organizerSettingsRelations = relations(organizerSettingsTable, ({ one }) => ({
  organizer: one(organizersTable, {
    fields: [organizerSettingsTable.organizerId],
    references: [organizersTable.id],
  }),
}));

export type OrganizerSettings = typeof organizerSettingsTable.$inferSelect;
export type NewOrganizerSettings = typeof organizerSettingsTable.$inferInsert;
export type UpdateOrganizerSettings = Partial<NewOrganizerSettings>;
