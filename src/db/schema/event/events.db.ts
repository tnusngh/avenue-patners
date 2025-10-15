import { eventSchema } from ".";
import {
  boolean,
  index,
  jsonb,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { geometry } from "drizzle-orm/pg-core";
import { organizersTable } from "@/db/schema/organizer/organizers.db";
import { enumToPgEnum } from "@/lib";
import { eventCategoryTable } from "./event_category.db";
import { countryTable } from "../common/country.db";
import { relations } from "drizzle-orm";
import { eventAttachmentsTable } from "@/db/schema/event/event_attachments.db";
import { eventsLineUpTable } from "@/db/schema/event/event_lineup.db";
import { eventTicketsTable } from "@/db/schema";

export enum EventType {
  TICKETED = "ticketed",
  RSVP = "rsvp",
}

export enum EventStatus {
  DRAFT = "draft",
  PUBLISHED = "published",
  CANCELLED = "cancelled",
}

export interface EventStats {
  totalOrganizerEarnings?: number;
  totalPlatformEarnings?: number;
  totalRefundAmount?: number;
  successRate?: number;
  totalTicketsSold?: number;
  totalTicketsAmount?: number;
  totalCheckedIn?: number;
}

export const eventTypes = eventSchema.enum("event_type", enumToPgEnum(EventType));
export const eventStatus = eventSchema.enum("event_status", enumToPgEnum(EventStatus));
export const eventsTable = eventSchema.table(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    serialNumber: serial("serial_number").notNull(),
    organizerId: uuid("organizer_id")
      .notNull()
      .references(() => organizersTable.id),
    name: text("name"),
    slug: text("slug").notNull().unique(),
    type: eventTypes("type"),
    timezone: text("timezone"),
    timezoneAbbreviation: text("timezone_abbreviation"),
    startDate: timestamp("start_date", { withTimezone: true }),
    endDate: timestamp("end_date", { withTimezone: true }),
    openTime: text("open_time"),
    categoryId: uuid("category_id").references(() => eventCategoryTable.id),
    venueName: text("venue_name"),
    venueAddress: text("venue_address"),
    description: text("description"),
    flyer: text("flyer"),
    refundPolicy: text("refund_policy"),
    currency: text("currency"),
    country: uuid("country").references(() => countryTable.id),
    isShowAttendee: boolean("is_show_attendee").default(true),
    isPublic: boolean("is_public").default(true),
    isActive: boolean("is_active").default(true),
    status: eventStatus("status").default(EventStatus.PUBLISHED).notNull(),
    stats: jsonb("stats")
      .default({
        totalOrganizerEarnings: 0,
        totalPlatformEarnings: 0,
        totalRefundAmount: 0,
        successRate: 0,
        totalTicketsSold: 0,
        totalTicketsAmount: 0,
        totalCheckedIn: 0,
      })
      .notNull()
      .$type<EventStats>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    // Legacy fields - will be removed after migration
    latitude: text("latitude"),
    longitude: text("longitude"),
    // New PostGIS geometry field
    location: geometry("location", { type: "point", srid: 4326 }),
  },
  (table: any) => [
    uniqueIndex("event_slug_idx").on(table.slug),
    uniqueIndex("event_serial_number_idx").on(table.serialNumber),
    index("event_organizer_id_idx").on(table.organizerId),
    index("event_created_at_idx").on(table.createdAt),
    index("event_is_active_idx").on(table.isActive),
    index("event_name_idx").on(table.name),
    index("event_is_public_idx").on(table.isPublic),
    index("event_deleted_at_idx").on(table.deletedAt),
    index("event_start_date_idx").on(table.startDate),
    index("event_end_date_idx").on(table.endDate),
    index("event_category_idx").on(table.categoryId),
    index("event_status_idx").on(table.status),
    index("event_location_idx").using("gist", table.location),
  ],
);

export const eventsRelations = relations(eventsTable, ({ one, many }) => ({
  organizer: one(organizersTable, {
    fields: [eventsTable.organizerId],
    references: [organizersTable.id],
  }),
  category: one(eventCategoryTable, {
    fields: [eventsTable.categoryId],
    references: [eventCategoryTable.id],
  }),
  country: one(countryTable, {
    fields: [eventsTable.country],
    references: [countryTable.id],
  }),
  attachments: many(eventAttachmentsTable),
  lineUps: many(eventsLineUpTable),
  tickets: many(eventTicketsTable),
}));

export type Event = typeof eventsTable.$inferSelect;
export type NewEvent = typeof eventsTable.$inferInsert;
export type UpdateEvent = Partial<NewEvent>;
