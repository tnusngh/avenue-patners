import { uuid, text, timestamp, boolean, index, uniqueIndex } from "drizzle-orm/pg-core";
import { organizersTable } from "../user/organizers.db";
import { enumToPgEnum } from "@/lib";
import eventSchema from ".";

export enum EventType {
  TICKETED = "ticketed",
  RSVP = "rsvp",
}

export const eventTypes = eventSchema.enum("event_type", enumToPgEnum(EventType));
export const eventsTable = eventSchema.table(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizerId: uuid("organizer_id")
      .notNull()
      .references(() => organizersTable.id),
    eventName: text("event_name").notNull(),
    eventSlug: text("event_slug").notNull().unique(),
    eventType: eventTypes("event_type").notNull(),
    timezone: text("timezone").notNull(),
    startDate: timestamp("start_date", { withTimezone: true, mode: "date" }).notNull(),
    endDate: timestamp("end_date", { withTimezone: true, mode: "date" }).notNull(),
    openTime: text("open_time").notNull(),
    category: text("category").notNull(),
    venueName: text("venue_name").notNull(),
    venueAddress: text("venue_address").notNull(),
    eventDescription: text("event_description"),
    eventFlyer: text("event_flyer").notNull(),
    refundPolicy: text("refund_policy").notNull(),
    currency: text("currency").notNull(),
    country: text("country").notNull(),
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
    index("event_organizer_id_idx").on(table.organizerId),
    index("event_created_at_idx").on(table.createdAt),
    index("event_is_active_idx").on(table.isActive),
    index("event_name_idx").on(table.eventName),
    index("event_is_public_idx").on(table.isPublic),
    index("event_deleted_at_idx").on(table.deletedAt),
  ],
);

export type Event = typeof eventsTable.$inferSelect;
export type NewEvent = typeof eventsTable.$inferInsert;
export type UpdateEvent = Partial<NewEvent>;
