import { integer, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { eventSchema } from ".";
import { eventsTable } from "./events.db";
import { enumToPgEnum } from "@/lib";
import { relations } from "drizzle-orm";

export enum EventAttachmentType {
  IMAGE = "image",
  VIDEO = "video",
  AUDIO = "audio",
  DOCUMENT = "document",
}

export const eventAttachmentType = eventSchema.enum(
  "attachment_type",
  enumToPgEnum(EventAttachmentType),
);
export const eventAttachmentsTable = eventSchema.table("event_attachments", {
  id: uuid("id").primaryKey().defaultRandom(),
  eventId: uuid("event_id")
    .notNull()
    .references(() => eventsTable.id),
  type: eventAttachmentType("type").notNull(),
  url: text("url").notNull(),
  order: integer("order").default(0).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});

export const eventAttachmentsRelations = relations(eventAttachmentsTable, ({ one }) => ({
  event: one(eventsTable, {
    fields: [eventAttachmentsTable.eventId],
    references: [eventsTable.id],
  }),
}));

export type EventAttachment = typeof eventAttachmentsTable.$inferSelect;
export type NewEventAttachment = typeof eventAttachmentsTable.$inferInsert;
export type UpdateEventAttachment = Partial<NewEventAttachment>;
