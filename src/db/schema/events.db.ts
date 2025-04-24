import { pgTable, uuid, text, timestamp, boolean } from "drizzle-orm/pg-core";
import { organizers } from "./organizers.db";

export const events = pgTable("events", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizer_id: uuid("organizer_id")
    .notNull()
    .references(() => organizers.id),
  event_name: text("event_name").notNull(),
  event_slug: text("event_slug").notNull(),
  event_type: text("event_type").notNull(),
  timezone: text("timezone").notNull(),
  start_date: timestamp("start_date", { withTimezone: true }).notNull(),
  end_date: timestamp("end_date", { withTimezone: true }).notNull(),
  open_time: text("open_time"),
  category: text("category"),
  venue_name: text("venue_name"),
  venue_address: text("venue_address"),
  event_description: text("event_description"),
  event_flyer: text("event_flyer"),
  refund_policy: text("refund_policy"),
  currency: text("currency").notNull(),
  country: text("country").notNull(),
  isLive: boolean("isLive").default(false).notNull(),
  isDeactivated: boolean("isDeactivated").default(false).notNull(),
  isShowAttendee: boolean("isShowAttendee").default(true).notNull(),
  isPublic: boolean("isPublic").default(true).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  last_updated_at: timestamp("last_updated_at", { withTimezone: true }).defaultNow().notNull(),
});
