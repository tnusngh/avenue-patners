import { relations } from "drizzle-orm";
import { eventsTable } from "./event/events.db";
import { organizersTable } from "./user/organizers.db";
import { eventsLineUpTable } from "./event/event_lineup.db";
import { eventTicketsTable } from "./event/event_tickets.db";
import { eventCategoryTable } from "./event/event_category.db";
import { eventAttachmentsTable } from "./event/event_attachments.db";

/**
 * NOTE: This file is used for table which are in different files.
 * A common file is created to avoid cyclic dependencies.
 *
 * If both tables are in single file, please create relations in that file only to avoid mess
 */

export const eventsRelations = relations(eventsTable, ({ one, many }) => ({
  organizer: one(organizersTable, {
    fields: [eventsTable.organizerId],
    references: [organizersTable.id],
  }),
  lineUps: many(eventsLineUpTable, {
    relationName: "event",
  }),
  tickets: many(eventTicketsTable, {
    relationName: "event",
  }),
  categoryId: one(eventCategoryTable, {
    fields: [eventsTable.categoryId],
    references: [eventCategoryTable.id],
  }),
  attachments: many(eventAttachmentsTable, {
    relationName: "event",
  }),
}));

export const eventAttachmentsRelations = relations(eventAttachmentsTable, ({ one }) => ({
  event: one(eventsTable, {
    fields: [eventAttachmentsTable.eventId],
    references: [eventsTable.id],
  }),
}));

export const eventCategoryRelations = relations(eventCategoryTable, ({ many }) => ({
  events: many(eventsTable),
}));

export const eventsLineUpRelation = relations(eventsLineUpTable, ({ one }) => ({
  event: one(eventsTable, {
    fields: [eventsLineUpTable.eventId],
    references: [eventsTable.id],
  }),
}));

export const organizersRelations = relations(organizersTable, ({ many }) => ({
  events: many(eventsTable),
}));

export const eventTicketsRelation = relations(eventTicketsTable, ({ one }) => ({
  event: one(eventsTable, {
    fields: [eventTicketsTable.eventId],
    references: [eventsTable.id],
  }),
}));
