import {
  eventCategoryTable,
  type NewEventCategory,
  type UpdateEventCategory,
} from "@/db/schema/event/event_category.db";
import logger from "@/lib/logger";
import { db, redis } from "@/db/connection";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import statusCodes from "@/config/status-codes";
import { DatabaseError } from "pg";

const cacheKey = "event-categories";

export namespace EventCategoryService {
  /**
   * Get event category by title
   * @param title title of event category
   * @param options getDeleted - if true, return deleted event category
   */
  export async function getByTitle(
    title: string,
    options: { getDeleted: boolean } = { getDeleted: false },
  ) {
    try {
      const [eventCategory] = await db
        .select()
        .from(eventCategoryTable)
        .where(
          and(
            eq(eventCategoryTable.title, title),
            options?.getDeleted ? undefined : isNull(eventCategoryTable.deletedAt),
          ),
        );

      return eventCategory;
    } catch (err) {
      logger.error("Error getting event category", {
        module: "event",
        action: "service:getEventCategoryById",
        error: err,
      });

      throw err;
    }
  }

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

      // invalidate cache
      try {
        await redis.del(cacheKey);
      } catch (err) {
        logger.error("Error invalidating cache", {
          module: "event",
          action: "service:createEventCategory",
          error: err,
        });
      }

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
    // check if categories exist in the cache
    try {
      const cachedCategories = await redis.get(cacheKey);
      if (cachedCategories) {
        return JSON.parse(cachedCategories);
      }
    } catch (err) {
      logger.error("Error getting categories from cache", {
        module: "event",
        action: "service:getAllEventCategories",
        error: err,
      });
    }

    const result = await db
      .select({
        ...(options?.serialize
          ? {
              id: eventCategoryTable.id,
              title: eventCategoryTable.title,
            }
          : undefined),
      })
      .from(eventCategoryTable)
      .where(isNull(eventCategoryTable.deletedAt));

    // set categories to cache
    try {
      await redis.set(cacheKey, JSON.stringify(result), { EX: 60 * 60 * 24 });
    } catch (err) {
      logger.error("Error setting categories to cache", {
        module: "event",
        action: "service:getAllEventCategories",
        error: err,
      });
    }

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

      // invalidate cache
      try {
        await redis.del(cacheKey);
      } catch (err) {
        logger.error("Error invalidating cache", {
          module: "event",
          action: "service:updateById",
          error: err,
        });
      }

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

      // invalidate cache
      try {
        await redis.del(cacheKey);
      } catch (err) {
        logger.error("Error invalidating cache", {
          module: "event",
          action: "service:deleteById",
          error: err,
        });
      }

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
