import logger from "@/lib/logger";
import { db } from "../connection";
import {
  type UserSavedEventsInsert,
  userSavedEventsTable,
} from "../schema/user/users_saved_events.db";
import { eq } from "drizzle-orm";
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
        err,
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
          slug: eventsTable.eventSlug,
          name: eventsTable.eventName,
          description: eventsTable.eventDescription,
          flyer: eventsTable.eventFlyer,
          startDate: eventsTable.startDate,
          category: eventCategoryTable.title,
          organizer: organizersTable.organizerName,
        })
        .from(userSavedEventsTable)
        .where(eq(userSavedEventsTable.userId, userId))
        .leftJoin(eventsTable, eq(userSavedEventsTable.eventId, eventsTable.id))
        .leftJoin(eventCategoryTable, eq(eventsTable.categoryId, eventCategoryTable.id))
        .leftJoin(organizersTable, eq(eventsTable.organizerId, organizersTable.id));

      return savedEvents;
    } catch (err) {
      logger.error("Error fetching user saved events", {
        module: "user",
        action: "service:getSavedEventsByUserId",
        err,
      });

      throw err;
    }
  }
}
