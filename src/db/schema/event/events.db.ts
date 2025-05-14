import eventSchema from ".";
import { boolean, index, serial, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { organizersTable } from "@/db/schema/user/organizers.db";
import { enumToPgEnum } from "@/lib";
import { eventCategoryTable } from "./event_category.db";
import { countryTable } from "../common/country.db";

export enum EventType {
  TICKETED = "ticketed",
  RSVP = "rsvp",
}

export const eventTypes = eventSchema.enum("event_type", enumToPgEnum(EventType));
export const eventsTable = eventSchema.table(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    serialNumber: serial("serial_number").notNull(),
    organizerId: uuid("organizer_id")
      .notNull()
      .references(() => organizersTable.id),
    eventName: text("event_name").notNull(),
    eventSlug: text("event_slug").notNull().unique(),
    eventType: eventTypes("event_type").notNull(),
    timezone: text("timezone").notNull(),
    startDate: timestamp("start_date", { withTimezone: true }).notNull(),
    endDate: timestamp("end_date", { withTimezone: true }).notNull(),
    openTime: text("open_time").notNull(),
    categoryId: uuid("event_category_id")
      .notNull()
      .references(() => eventCategoryTable.id, {
        onDelete: "cascade",
      }),
    venueName: text("venue_name").notNull(),
    venueAddress: text("venue_address").notNull(),
    eventDescription: text("event_description"),
    eventFlyer: text("event_flyer").notNull(),
    refundPolicy: text("refund_policy").notNull(),
    currency: text("currency").notNull(),
    country: uuid("country")
      .notNull()
      .references(() => countryTable.id),
    isLive: boolean("is_live").default(false).notNull(),
    isShowAttendee: boolean("is_show_attendee").default(true).notNull(),
    isPublic: boolean("is_public").default(true).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("event_slug_idx").on(table.eventSlug),
    uniqueIndex("event_serial_number_idx").on(table.serialNumber),
    index("event_organizer_id_idx").on(table.organizerId),
    index("event_created_at_idx").on(table.createdAt),
    index("event_is_active_idx").on(table.isActive),
    index("event_name_idx").on(table.eventName),
    index("event_is_public_idx").on(table.isPublic),
    index("event_deleted_at_idx").on(table.deletedAt),
    index("event_start_date_idx").on(table.startDate),
    index("event_end_date_idx").on(table.endDate),
    index("event_category_idx").on(table.categoryId),
  ],
);

export type Event = typeof eventsTable.$inferSelect;
export type NewEvent = typeof eventsTable.$inferInsert;
export type UpdateEvent = Partial<NewEvent>;
