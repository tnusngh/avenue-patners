import { index, jsonb, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { eventsTable } from "./events.db";
import { organizersTable } from "../organizer/organizers.db";
import { relations } from "drizzle-orm";
import { eventSchema } from ".";

export interface EventTrackingLinkStats {
  totalRevenueAmount?: number;
  totalTicketsSold?: number;
}

export const eventTrackingLinksTable = eventSchema.table(
  "event_tracking_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    link: text("link").notNull(),
    description: text("description"),
    title: text("title").notNull(),
    eventId: uuid("event_id").references(() => eventsTable.id),
    organizerId: uuid("organizer_id").references(() => organizersTable.id),
    stats: jsonb("stats").$type<EventTrackingLinkStats>().notNull().default({
      totalRevenueAmount: 0,
      totalTicketsSold: 0,
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("idx_tracking_links_event_id").on(table.eventId),
    index("idx_tracking_links_organizer_id").on(table.organizerId),
    index("idx_tracking_links_link").on(table.link),
  ],
);

export const trackingLinksTableRelations = relations(eventTrackingLinksTable, ({ one }) => ({
  event: one(eventsTable, {
    fields: [eventTrackingLinksTable.eventId],
    references: [eventsTable.id],
  }),
  organizer: one(organizersTable, {
    fields: [eventTrackingLinksTable.organizerId],
    references: [organizersTable.id],
  }),
}));

export type TrackingLink = typeof eventTrackingLinksTable.$inferSelect;
export type NewTrackingLink = typeof eventTrackingLinksTable.$inferInsert;
export type UpdateTrackingLink = Partial<NewTrackingLink>;
