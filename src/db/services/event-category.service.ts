import {
  eventCategoryTable,
  type NewEventCategory,
  UpdateEventCategory,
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
        error: err,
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
        ...(options?.serialize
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
  export async function updateById(id: string, eventCategory: UpdateEventCategory) {
    try {
      const [updatedCategory] = await db
        .update(eventCategoryTable)
        .set({ ...eventCategory, updatedAt: new Date() })
        .where(eq(eventCategoryTable.id, id))
        .returning();

      return updatedCategory;
    } catch (err) {
      logger.error("Error updating event category", {
        module: "event",
        action: "service:updateEventCategory",
        error: err,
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
        error: err,
      });

      throw err;
    }
  }
}
