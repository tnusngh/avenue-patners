import { index, numeric, text, timestamp } from "drizzle-orm/pg-core";

import { uuid } from "drizzle-orm/pg-core";
import { eventSchema } from ".";
import { eventsTable } from "./events.db";
import { relations } from "drizzle-orm";

export const eventsLineUpTable = eventSchema.table(
  "events_line_up",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => eventsTable.id, { onDelete: "cascade" }),
    artistName: text("artist_name"),
    artistSocial: text("artist_social"),
    artistFlyer: text("artist_flyer"),
    performanceOrder: numeric("performance_order", { mode: "number" }).notNull(),
    performanceTime: text("performance_time"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table: any) => [index("events_line_up_event_idx").on(table.eventId)],
);

export const eventsLineUpRelations = relations(eventsLineUpTable, ({ one }) => ({
  event: one(eventsTable, {
    fields: [eventsLineUpTable.eventId],
    references: [eventsTable.id],
  }),
}));

export type EventLineUp = typeof eventsLineUpTable.$inferSelect;
export type NewEventLineUp = typeof eventsLineUpTable.$inferInsert;
export type UpdateEventLineUp = Partial<NewEventLineUp>;
