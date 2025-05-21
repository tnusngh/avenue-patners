import logger from "@/lib/logger";
import { db } from "../connection";
import {
  type UserSavedEventsInsert,
  userSavedEventsTable,
} from "../schema/user/users_saved_events.db";
import { and, eq, isNull } from "drizzle-orm";
import { eventCategoryTable, eventsTable, organizersTable } from "../schema";

export namespace UserSavedEventsService {
  /**
   * Create a new user saved event
   * @param payload - The user saved event data
   * @returns The created user saved event
   */
  export async function create(payload: UserSavedEventsInsert) {
    try {
      const [savedEvent] = await db
        .insert(userSavedEventsTable)
        .values({
          eventId: payload.eventId,
          userId: payload.userId,
        })
        .returning();

      logger.audit("User saved event created", {
        module: "user",
        action: "service:create",
        userId: payload.userId,
        eventId: payload.eventId,
      });

      return savedEvent;
    } catch (err) {
      logger.error("Error saving user saved event", {
        module: "user",
        action: "service:create",
        error: err,
      });

      throw err;
    }
  }

  /**
   * Get all saved events by user ID
   * @param userId - The user ID
   * @returns The saved event for the user
   */
  export async function getSavedEventsByUserId(userId: string) {
    try {
      const savedEvents = await db
        .select({
          name: eventsTable.eventName,
          slug: eventsTable.eventSlug,
          type: eventsTable.eventType,
          timezone: eventsTable.timezone,
          startDate: eventsTable.startDate,
          endDate: eventsTable.endDate,
          venueName: eventsTable.venueName,
          flyer: eventsTable.eventFlyer,
          createdAt: eventsTable.createdAt,
          category: eventCategoryTable.title,
        })
        .from(userSavedEventsTable)
        .where(and(eq(userSavedEventsTable.userId, userId), isNull(userSavedEventsTable.deletedAt)))
        .leftJoin(eventsTable, eq(userSavedEventsTable.eventId, eventsTable.id))
        .leftJoin(eventCategoryTable, eq(eventsTable.categoryId, eventCategoryTable.id));

      return savedEvents;
    } catch (err) {
      logger.error("Error fetching user saved events", {
        module: "user",
        action: "service:getSavedEventsByUserId",
        error: err,
      });

      throw err;
    }
  }

  export async function deleteSavedEvent(userId: string, eventId: string) {
    try {
      const deletedEvent = await db
        .update(userSavedEventsTable)
        .set({ deletedAt: new Date() })
        .where(
          and(eq(userSavedEventsTable.userId, userId), eq(userSavedEventsTable.eventId, eventId)),
        )
        .returning();

      logger.audit("User saved event deleted", {
        module: "user",
        action: "service:deleteSavedEvent",
        eventId: eventId,
        userId: userId,
      });

      return deletedEvent;
    } catch (err) {
      logger.error("Error deleting user saved event", {
        module: "user",
        action: "service:deleteSavedEvent",
        error: err,
      });

      throw err;
    }
  }

  export async function getSavedEventById(userId: string, eventId: string) {
    try {
      const [savedEvent] = await db
        .select()
        .from(userSavedEventsTable)
        .where(
          and(
            eq(userSavedEventsTable.userId, userId),
            eq(userSavedEventsTable.eventId, eventId),
            isNull(userSavedEventsTable.deletedAt),
          ),
        )
        .limit(1);

      return savedEvent;
    } catch (err) {
      logger.error("Error fetching user saved event by ID", {
        module: "user",
        action: "service:getSavedEventById",
        error: err,
      });

      throw err;
    }
  }
}
