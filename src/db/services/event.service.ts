import logger from "@/lib/logger";
import { db } from "../connection";
import {
  type Event,
  eventsTable,
  type NewEvent,
  type UpdateEvent,
} from "../schema/event/events.db";
import { type Organizer, organizersTable } from "../schema/user/organizers.db";
import { and, count, desc, eq, isNull, like } from "drizzle-orm";
import StatusCodes from "@/config/status-codes";
import {
  type EventLineUp,
  eventsLineUpTable,
  type NewEventLineUp,
  type UpdateEventLineUp,
} from "../schema/event/event_lineup.db";
import {
  type EventTicket,
  eventTicketsTable,
  type NewEventTicket,
  type UpdateEventTicket,
} from "../schema/event/event_tickets.db";
import { eventCategoryTable } from "@/db/schema";

type CreateEventServicePayload = NewEvent & { lineUps?: Omit<NewEventLineUp, "eventId">[] } & {
  tickets?: Omit<NewEventTicket, "eventId">[];
};
type UpdateEventServicePayload = UpdateEvent & { lineUps?: UpdateEventLineUp[] } & {
  tickets?: UpdateEventTicket[];
};
type EventWithRelations = Event & {
  organizer?: Organizer;
  lineUps?: EventLineUp[];
  tickets?: EventTicket[];
};

export namespace EventService {
  /**
   * @description Creates a new event
   *
   * @param event - The event to create
   * @returns The created event
   */
  export async function create(event: CreateEventServicePayload) {
    try {
      // create event using transaction
      const createdEvent = await db.transaction(async (tx) => {
        const [newEvent] = await tx.insert(eventsTable).values(event).returning();
        if (event.lineUps) {
          await tx.insert(eventsLineUpTable).values(
            event.lineUps.map((lineUp) => ({
              ...lineUp,
              eventId: newEvent.id,
              createdAt: new Date(),
            })),
          );
        }
        if (event.tickets) {
          await tx.insert(eventTicketsTable).values(
            event.tickets.map((ticket) => ({
              ...ticket,
              eventId: newEvent.id,
              createdAt: new Date(),
            })),
          );
        }
        return newEvent;
      });

      logger.audit(`Event created: ${createdEvent.id}`, {
        module: "event",
        action: "service:create",
        organizerId: createdEvent.organizerId,
      });

      return createdEvent;
    } catch (error) {
      logger.error("Error creating event:", {
        module: "event",
        action: "service:create",
        error: error instanceof Error ? error.message : "Unknown error",
      });
      throw error;
    }
  }

  /**
   * @description Get all events
   *
   * @param options - The options for the query
   * @returns The events
   */
  export async function getAll(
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
      /**
       * @description The page number
       */
      page?: number;
      /**
       * @description The limit
       */
      limit?: number;
      /**
       * @description The search query
       */
      searchQuery?: string;
    } = { publicOnly: false, activeOnly: false, serialize: false, withOrganizer: false },
  ) {
    try {
      const events = await db.query.eventsTable.findMany({
        with: {
          organizer: options.withOrganizer
            ? {
                columns: {
                  organizerName: true,
                },
              }
            : undefined,
          categoryId: {
            columns: {
              title: true,
            },
          },
        },
        where: and(
          options.publicOnly ? eq(eventsTable.isPublic, true) : undefined,
          options.activeOnly ? eq(eventsTable.isActive, true) : undefined,
          options.searchQuery ? like(eventsTable.eventName, `%${options.searchQuery}%`) : undefined,
          isNull(eventsTable.deletedAt), // ensure event is not deleted
        ),
        // Sort events by creation date in descending order (newest first)
        orderBy: [desc(eventsTable.createdAt)],

        // Calculate offset for pagination:
        // If page is undefined, defaults to 1
        // If limit is undefined, defaults to 10
        // Example: page 2 with limit 10 = offset of 20 (skips first 20 records)
        offset: (options.page ?? 1) * (options.limit ?? 10),

        // Limit number of records returned per page
        // Defaults to 10 if limit is undefined
        limit: options.limit ?? 10,
        columns: {
          id: true,
          eventName: true,
          eventSlug: true,
          startDate: true,
          endDate: true,
          eventFlyer: true,
          isLive: true,
          isPublic: true,
          isActive: true,
          createdAt: true,
        },
      });

      // Transform the response to flatten category title
      const transformedEvents = events.map((event) => ({
        ...event,
        category: event.categoryId.title,
        categoryId: undefined,
        organizer: event.organizer?.organizerName,
      }));

      // Calculate total number of pages
      const totalPages = Math.ceil(events.length / (options.limit ?? 10));

      return {
        events: transformedEvents,
        totalPages,
      };
    } catch (error) {
      logger.error("Error fetching all events:", {
        module: "event",
        action: "service:getAll",
        error: error instanceof Error ? error.message : "Unknown error",
      });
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
  export async function getBySlug(
    slug: string,
    options: {
      serialize?: boolean;
      withOrganizer?: boolean;
      withLineUps?: boolean;
      withTickets?: boolean;
    } = {
      serialize: false,
      withOrganizer: false,
      withLineUps: true,
      withTickets: true,
    },
  ) {
    try {
      // First get the event
      const [event] = await db
        .select()
        .from(eventsTable)
        .where(and(eq(eventsTable.eventSlug, slug), isNull(eventsTable.deletedAt)));

      if (!event) {
        return null;
      }

      const eventWithRelations: EventWithRelations = { ...event };

      // If we need organizer, fetch it
      if (options.withOrganizer) {
        const [organizer] = await db
          .select()
          .from(organizersTable)
          .where(eq(organizersTable.id, event.organizerId));
        eventWithRelations.organizer = organizer;
      }

      // If we need lineups, fetch them
      if (options.withLineUps) {
        const lineUps = await db
          .select()
          .from(eventsLineUpTable)
          .where(and(eq(eventsLineUpTable.eventId, event.id), isNull(eventsLineUpTable.deletedAt)));
        eventWithRelations.lineUps = lineUps;
      }

      if (options.withTickets) {
        const tickets = await db
          .select()
          .from(eventTicketsTable)
          .where(and(eq(eventTicketsTable.eventId, event.id), isNull(eventTicketsTable.deletedAt)));
        eventWithRelations.tickets = tickets;
      }

      const [eventCategory] = await db
        .select()
        .from(eventCategoryTable)
        .where(eq(eventCategoryTable.id, eventWithRelations.categoryId));

      // If we need to serialize, only return specific fields
      if (options.serialize) {
        return {
          category: eventCategory.title,
          country: eventWithRelations.country,
          createdAt: eventWithRelations.createdAt,
          currency: eventWithRelations.currency,
          endDate: eventWithRelations.endDate,
          startDate: eventWithRelations.startDate,
          eventDescription: eventWithRelations.eventDescription,
          eventName: eventWithRelations.eventName,
          eventSlug: eventWithRelations.eventSlug,
          eventType: eventWithRelations.eventType,
          isLive: eventWithRelations.isLive,
          organizer: eventWithRelations.organizer
            ? {
                organizerName: eventWithRelations.organizer.organizerName,
                organizerProfileImage: eventWithRelations.organizer.organizerProfileImage,
                organizerSlug: eventWithRelations.organizer.organizerSlug,
                organizerBio: eventWithRelations.organizer.organizerBio,
                organizerCoverImage: eventWithRelations.organizer.organizerCoverImage,
                organizerWebsite: eventWithRelations.organizer.organizerWebsite,
              }
            : undefined,
          lineUps: eventWithRelations.lineUps
            ? eventWithRelations.lineUps.map((lineUp) => ({
                artistName: lineUp.artistName,
                artistSocial: lineUp.artistSocial,
                artistFlyer: lineUp.artistFlyer,
                performanceOrder: lineUp.performanceOrder,
              }))
            : undefined,
          tickets: eventWithRelations.tickets
            ? eventWithRelations.tickets.map((ticket) => ({
                name: ticket.name,
                price: ticket.price,
                startDate: ticket.startDate,
                endDate: ticket.endDate,
                minPurchasePower: ticket.minPurchasePower,
                maxPurchasePower: ticket.maxPurchasePower,
                description: ticket.description,
              }))
            : undefined,
        };
      }

      return eventWithRelations;
    } catch (error) {
      logger.error("Error finding event by slug:", {
        module: "event",
        action: "service:getBySlug",
        error: error instanceof Error ? error.message : "Unknown error",
      });
      throw error;
    }
  }

  /**
   * @description Update an event
   *
   * @param slug - The slug of the event
   * @param event - The event to update
   * @returns The updated event
   */
  export async function update(slug: string, event: UpdateEventServicePayload) {
    try {
      const updatedEvent = await db.transaction(async (tx) => {
        const [updatedEvent] = await tx
          .update(eventsTable)
          .set(event)
          .where(eq(eventsTable.eventSlug, slug))
          .returning();

        // if we have end date then check if it's greater than start date
        if (updatedEvent.endDate < updatedEvent.startDate) {
          await Promise.reject({
            message: "End date should be in future",
            code: StatusCodes.PAST_END_DATE,
          });
        }

        // delete existing line ups and create new ones
        if (event.lineUps) {
          await tx.delete(eventsLineUpTable).where(eq(eventsLineUpTable.eventId, updatedEvent.id));
          await tx.insert(eventsLineUpTable).values(
            event.lineUps.map((lineUp) => ({
              eventId: updatedEvent.id,
              artistName: lineUp.artistName ?? "",
              artistSocial: lineUp.artistSocial ?? "",
              artistFlyer: lineUp.artistFlyer ?? "",
              performanceOrder: lineUp.performanceOrder ?? 0,
            })),
          );
        }

        return updatedEvent;
      });

      if (!updatedEvent) {
        return Promise.reject({
          code: StatusCodes.EVENT_NOT_FOUND,
          message: "Event not found",
        });
      }

      logger.audit(`Event updated: ${updatedEvent.id}`, {
        module: "event",
        action: "service:update",
        organizerId: updatedEvent.organizerId,
      });

      return updatedEvent;
    } catch (error) {
      logger.error("Error updating event:", {
        module: "event",
        action: "service:update",
        error: error instanceof Error ? error.message : "Unknown error",
      });
      throw error;
    }
  }

  /**
   * @description Soft delete an event
   *
   * @param slug - The slug of the event
   * @returns The deleted event
   */
  export async function softDelete(slug: string) {
    try {
      const deletedEvent = await db
        .update(eventsTable)
        .set({ deletedAt: new Date() })
        .where(and(eq(eventsTable.eventSlug, slug), isNull(eventsTable.deletedAt)))
        .returning();

      if (!deletedEvent.length) {
        return Promise.reject({
          code: StatusCodes.EVENT_NOT_FOUND,
          message: "Event not found",
        });
      }

      logger.audit(`Event soft deleted: ${deletedEvent[0].id}`, {
        module: "event",
        action: "service:softDelete",
        organizerId: deletedEvent[0].organizerId,
      });

      return deletedEvent;
    } catch (error) {
      logger.error("Error soft deleting event:", {
        module: "event",
        action: "service:softDelete",
        error: error instanceof Error ? error.message : "Unknown error",
      });
      throw error;
    }
  }

  export async function getSlugCount(slug: string) {
    const [slugCount] = await db
      .select({ count: count() })
      .from(eventsTable)
      .where(eq(eventsTable.eventSlug, slug));
    return slugCount.count;
  }
}
