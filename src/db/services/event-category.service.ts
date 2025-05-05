import {
  type EventCategory,
  eventCategoryTable,
  type NewEventCategory,
} from "@/db/schema/event/event_category.db";
import logger from "@/lib/logger";
import { db } from "@/db/connection";
import { eq } from "drizzle-orm";

export namespace EventCategoryService {
  /**
   * Create a new event category
   * @param eventCategory category details
   */
  export async function create(eventCategory: NewEventCategory) {
    try {
      const newCategory = await db.insert(eventCategoryTable).values(eventCategory);
      return [newCategory];
    } catch (err) {
      logger.error("Error creating event category", {
        module: "event",
        action: "service:createEventCategory",
      });

      throw err;
    }
  }

  /**
   * Get all event categories from database
   * @param options serialize - if true, only return id and title
   */
  export async function getAll(options?: { serialize?: boolean }) {
    return db
      .select({
        ...(options.serialize
          ? {
              id: eventCategoryTable.id,
              title: eventCategoryTable.title,
            }
          : undefined),
      })
      .from(eventCategoryTable);
  }

  /**
   * Update event category
   * @param id id of event
   * @param eventCategory new payload
   */
  export async function updateById(id: string, eventCategory: EventCategory) {
    try {
      const [updatedCategory] = await db
        .update(eventCategoryTable)
        .set(eventCategory)
        .where(eq(eventCategoryTable.id, id))
        .returning();

      return updatedCategory;
    } catch (err) {
      logger.error("Error updating event category", {
        module: "event",
        action: "service:updateEventCategory",
      });

      throw err;
    }
  }

  /**
   * Delete event category from DB
   * @param id of event category
   */
  export async function deleteById(id: string) {
    try {
      const [deletedCategory] = await db
        .update(eventCategoryTable)
        .set({
          deletedAt: new Date(),
        })
        .where(eq(eventCategoryTable.id, id))
        .returning();

      return deletedCategory;
    } catch (err) {
      logger.error("Error deleting event category", {
        module: "event",
        action: "service:deleteEventCategory",
      });

      throw err;
    }
  }
}
