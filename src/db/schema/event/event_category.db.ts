import eventSchema from "@/db/schema/event/index";
import { text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

export const eventCategoryTable = eventSchema.table(
  "event_category",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull().unique(),
    createdAt: timestamp("createdAt").notNull().defaultNow(),
    updatedAt: timestamp("updatedAt").notNull().defaultNow(),
    deletedAt: timestamp("deletedAt"),
  },
  (table) => [uniqueIndex("event_category_title_idx").on(table.title)],
);

export type EventCategory = typeof eventCategoryTable.$inferSelect;
export type NewEventCategory = typeof eventCategoryTable.$inferInsert;
export type UpdateEventCategory = Partial<typeof eventCategoryTable.$inferInsert>;
