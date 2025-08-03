import {
  eventCategoryTable,
  type NewEventCategory,
  type UpdateEventCategory,
} from "@/db/schema/event/event_category.db";
import logger from "@/lib/logger";
import { db } from "@/db/connection";
import { eq, isNotNull, isNull } from "drizzle-orm";
import statusCodes from "@/config/status-codes";
import { DatabaseError } from "pg";

export namespace EventCategoryService {
  /**
   * Create a new event category
   * @param eventCategory category details
   */
  export async function create(eventCategory: NewEventCategory) {
    try {
      const newCategory = await db
        .insert(eventCategoryTable)
        .values(eventCategory)
        .onConflictDoUpdate({
          target: eventCategoryTable.title,
          targetWhere: isNotNull(eventCategoryTable.deletedAt),
          set: {
            deletedAt: null,
            createdAt: new Date(),
            updatedAt: new Date(),
            title: eventCategory.title,
          },
          setWhere: eq(eventCategoryTable.title, eventCategory.title),
        })
        .returning();

      return [newCategory];
    } catch (err) {
      // if category already exists but deleted is set then undo delete
      if (err instanceof DatabaseError && err.code === statusCodes.DB_UNIQUE_VIOLATION) {
        await db
          .update(eventCategoryTable)
          .set({ deletedAt: null, createdAt: new Date(), updatedAt: new Date() });
      }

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
    const result = await db.query.eventCategoryTable.findMany({
      columns: options?.serialize
        ? {
            id: true,
            title: true,
          }
        : undefined,
      where: isNull(eventCategoryTable.deletedAt),
    });

    return result;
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
