import { relations } from "drizzle-orm";
import { eventsTable } from "./event/events.db";
import { organizersTable } from "./organizers.db";

export const eventsRelations = relations(eventsTable, ({ one }) => ({
  organizer: one(organizersTable, {
    fields: [eventsTable.organizerId],
    references: [organizersTable.id],
  }),
}));

export const organizersRelations = relations(organizersTable, ({ many }) => ({
  events: many(eventsTable),
}));
