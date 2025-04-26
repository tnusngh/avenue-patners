import { pgTable, uuid, text, timestamp, boolean, index, pgEnum } from "drizzle-orm/pg-core";
import { organizersTable } from "../organizers.db";
import { enumToPgEnum } from "@/lib";

export enum EventType {
  TICKETED = "ticketed",
  RSVP = "rsvp",
}

export const eventTypes = pgEnum("event_type", enumToPgEnum(EventType));
export const eventsTable = pgTable(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizerId: uuid("organizer_id")
      .notNull()
      .references(() => organizersTable.id),
    eventName: text("event_name").notNull(),
    eventSlug: text("event_slug").notNull(),
    eventType: eventTypes("event_type").notNull(),
    timezone: text("timezone").notNull(),
    startDate: timestamp("start_date", { withTimezone: true, mode: "date" }).notNull(),
    endDate: timestamp("end_date", { withTimezone: true, mode: "date" }).notNull(),
    openTime: text("open_time").notNull(),
    category: text("category").notNull(),
    venueName: text("venue_name").notNull(),
    venueAddress: text("venue_address").notNull(),
    eventDescription: text("event_description"),
    eventFlyer: text("event_flyer"),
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
    index("event_slug_idx").on(table.eventSlug),
    index("organizer_id_idx").on(table.organizerId),
  ],
);

export type Event = typeof eventsTable.$inferSelect;
export type NewEvent = typeof eventsTable.$inferInsert;
export type UpdateEvent = Partial<NewEvent>;
