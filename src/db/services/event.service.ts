import logger from "@/lib/logger";
import { db } from "../connection";
import { eventsTable, type NewEvent } from "../schema/events.db";
import { and, eq } from "drizzle-orm";

/**
 * @description Creates a new event
 *
 * @param event - The event to create
 * @returns The created event
 */
export async function createEventService(event: NewEvent) {
  try {
    const createdEvent = await db.insert(eventsTable).values(event).returning();

    logger.info(`Event created: ${createdEvent[0].id}`);

    return createdEvent;
  } catch (error) {
    logger.error("Error creating event:", error);
    throw error;
  }
}

/**
 * @description Get all events
 *
 * @param options - The options for the query
 * @returns The events
 */
export async function getAllEventsService(
  options: {
    /**
     * @description Whether to only return public events
     */
    publicOnly?: boolean;
    /**
     * @description Whether to only return active events
     */
    activeOnly?: boolean;
    /**
     * @description Whether to serialize the events
     */
    serialize?: boolean;
    /**
     * @description Whether to include the organizer in the events
     */
    withOrganizer?: boolean;
  } = { publicOnly: false, activeOnly: false, serialize: false, withOrganizer: false },
) {
  try {
    const events = await db.query.eventsTable.findMany({
      with: {
        organizer: options.withOrganizer ? true : undefined,
      },
      where: and(
        options.publicOnly ? eq(eventsTable.isPublic, true) : undefined,
        options.activeOnly ? eq(eventsTable.isActive, true) : undefined,
      ),
      columns: options.serialize
        ? {
            category: true,
            country: true,
            createdAt: true,
            currency: true,
            endDate: true,
            startDate: true,
            eventDescription: true,
            eventName: true,
            eventSlug: true,
            eventType: true,
            isLive: true,
          }
        : undefined,
    });

    return events;
  } catch (error) {
    logger.error("Error finding all events:", error);
    throw error;
  }
}

/**
 * @description Get an event by slug
 *
 * @param slug - The slug of the event
 * @param options - The options for the query
 * @returns The event
 */
export async function getEventBySlugService(
  slug: string,
  options: { serialize?: boolean; withOrganizer?: boolean } = {
    /**
     * @description Whether to serialize the event
     */
    serialize: false,
    /**
     * @description Whether to include the organizer in the event
     */
    withOrganizer: false,
  },
) {
  try {
    const event = await db.query.eventsTable.findFirst({
      where: eq(eventsTable.eventSlug, slug),
      with: {
        organizer: options.withOrganizer
          ? {
              columns: options.serialize
                ? {
                    organizerName: true,
                    organizerProfileImage: true,
                    organizerSlug: true,
                    organizerBio: true,
                    organizerCoverImage: true,
                    organizerWebsite: true,
                  }
                : undefined,
            }
          : undefined,
      },
      columns: options.serialize
        ? {
            category: true,
            country: true,
            createdAt: true,
            currency: true,
            endDate: true,
            startDate: true,
            eventDescription: true,
            eventName: true,
            eventSlug: true,
            eventType: true,
            isLive: true,
          }
        : undefined,
    });

    return event;
  } catch (error) {
    logger.error("Error finding event by slug:", error);
    throw error;
  }
}
