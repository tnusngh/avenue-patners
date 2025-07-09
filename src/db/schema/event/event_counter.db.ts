import { index, integer, uuid } from "drizzle-orm/pg-core";
import { eventSchema } from ".";
import { eventsTable } from "./events.db";
import { enumToPgEnum } from "@/lib";

export enum EventCounterType {
  SALE_REFERENCE = "sale_reference",
}

export const eventCounterTypeEnum = eventSchema.enum(
  "event_counter_type",
  enumToPgEnum(EventCounterType),
);

export const eventCounterTable = eventSchema.table(
  "event_counters",
  {
    eventId: uuid("event_id")
      .primaryKey()
      .notNull()
      .references(() => eventsTable.id),
    counterType: eventCounterTypeEnum("counter_type").notNull(),
    currentValue: integer("current_value").notNull().default(0),
  },
  (table: any) => [
    index("event_counters_event_id_idx").on(table.eventId),
    index("event_counters_counter_type_idx").on(table.counterType),
  ],
);

export type EventCounter = typeof eventCounterTable.$inferSelect;
export type NewEventCounter = typeof eventCounterTable.$inferInsert;
export type UpdateEventCounter = Partial<NewEventCounter>;
