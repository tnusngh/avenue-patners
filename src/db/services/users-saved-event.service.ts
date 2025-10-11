import logger from "@/lib/logger";
import { db } from "../connection";
import {
  type UserSavedEventsInsert,
  userSavedEventsTable,
} from "../schema/user/users_saved_events.db";
import { and, count, eq, isNull, desc } from "drizzle-orm";
import type { DBTransaction } from "../schema";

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
  export async function getSavedEventsByUserId(userId: string, options?: { tx?: DBTransaction }) {
    const queryBuilder = options?.tx ?? db;

    try {
      const whereClause = and(
        eq(userSavedEventsTable.userId, userId),
        isNull(userSavedEventsTable.deletedAt),
      );

      const events = await queryBuilder.query.userSavedEventsTable.findMany({
        columns: {},
        with: {
          event: {
            columns: {
              id: true,
              name: true,
              slug: true,
              type: true,
              timezone: true,
              startDate: true,
              endDate: true,
              venueName: true,
              flyer: true,
              createdAt: true,
            },
            with: {
              category: {
                columns: {
                  title: true,
                },
              },
            },
          },
        },
        where: whereClause,
        orderBy: [desc(userSavedEventsTable.createdAt)],
      });

      return events.map((event) => {
        return {
          ...event.event,
          category: event?.event?.category?.title,
        };
      });
    } catch (err) {
      logger.error("Error fetching user saved events", {
        module: "user",
        action: "service:getSavedEventsByUserId",
        error: err,
      });

      throw err;
    }
  }

  export async function getSavedEventsCountByUserId(userId: string) {
    try {
      const [{ count: eventCount }] = await db
        .select({ count: count() })
        .from(userSavedEventsTable)
        .where(
          and(eq(userSavedEventsTable.userId, userId), isNull(userSavedEventsTable.deletedAt)),
        );

      return eventCount;
    } catch (err) {
      logger.error("Error fetching user saved events count", {
        module: "user",
        action: "service:getSavedEventsCountByUserId",
        error: err,
      });

      throw err;
    }
  }

  export async function deleteSavedEvent(
    userId: string,
    eventId: string,
    options?: { tx?: DBTransaction },
  ) {
    const queryBuilder = options?.tx ?? db;

    try {
      const deletedEvent = await queryBuilder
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
