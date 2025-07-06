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

export interface EventStats {
  totalOrganizerEarnings?: number;
  totalPlatformEarnings?: number;
  totalRefundAmount?: number;
  successRate?: number;
  totalTicketsSold?: number;
  totalTicketsAmount?: number;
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
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    type: eventTypes("type").notNull(),
    timezone: text("timezone").notNull(),
    startDate: timestamp("start_date", { withTimezone: true }).notNull(),
    endDate: timestamp("end_date", { withTimezone: true }).notNull(),
    openTime: text("open_time").notNull(),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => eventCategoryTable.id, {
        onDelete: "cascade",
      }),
    venueName: text("venue_name").notNull(),
    venueAddress: text("venue_address").notNull(),
    description: text("description"),
    flyer: text("flyer").notNull(),
    refundPolicy: text("refund_policy").notNull(),
    currency: text("currency").notNull(),
    country: uuid("country")
      .notNull()
      .references(() => countryTable.id),
    isDiscoverable: boolean("is_discoverable").default(false).notNull(),
    isShowAttendee: boolean("is_show_attendee").default(true).notNull(),
    isPublic: boolean("is_public").default(true).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    stats: jsonb("stats")
      .default({
        totalOrganizerEarnings: 0,
        totalPlatformEarnings: 0,
        totalRefundAmount: 0,
        successRate: 0,
        totalTicketsSold: 0,
        totalTicketsAmount: 0,
      })
      .notNull()
      .$type<EventStats>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    latitude: text("latitude"),
    longitude: text("longitude"),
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
