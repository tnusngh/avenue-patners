import logger from "@/lib/logger";
import { db, redis } from "../connection";
import {
  type Event,
  eventsTable,
  type NewEvent,
  type UpdateEvent,
} from "../schema/event/events.db";
import { eventCategoryTable, type Organizer, organizersTable } from "@/db/schema";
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

        /** This tasks array will insert both lineups and tickets at the same time
         * instead of waiting for each other to resolve
         */
        const tasks: Promise<any>[] = [];

        if (event.lineUps) {
          tasks.push(
            tx.insert(eventsLineUpTable).values(
              event.lineUps.map((lineUp) => ({
                ...lineUp,
                eventId: newEvent.id,
                createdAt: new Date(),
              })),
            ),
          );
        }

        if (event.tickets) {
          tasks.push(
            tx.insert(eventTicketsTable).values(
              event.tickets.map((ticket) => ({
                ...ticket,
                eventId: newEvent.id,
                createdAt: new Date(),
              })),
            ),
          );
        }

        await Promise.all(tasks);

        // invalidate redis cache
        await redis.del("events:first10");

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
        error: error,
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
      liveOnly?: boolean;
      publicOnly?: boolean;
      activeOnly?: boolean;
      serialize?: boolean;
      withOrganizer?: boolean;
      page?: number;
      limit?: number;
      searchQuery?: string;
    } = {},
  ) {
    try {
      const page = options.page ?? 1;
      const limit = options.limit ?? 10;
      const offset = (page - 1) * limit;

      const shouldCache = options.page === 1 && limit === 10 && !options.searchQuery;
      const redisKey = `events:first10`;

      // Check if records exist in the redis cache
      if (shouldCache) {
        try {
          const cachedEvents = await redis.get(redisKey);

          if (cachedEvents) {
            logger.info("Fetched events from cache", {
              module: "event",
              action: "service:getAll",
            });

            return JSON.parse(cachedEvents);
          }
        } catch (err) {
          logger.error("Error fetching events from cache, Falling back to DB", {
            module: "event",
            action: "service:getAll",
            error: err,
          });
        }
      }

      // build WHERE clause
      const whereClause = and(
        options.liveOnly ? eq(eventsTable.isLive, true) : undefined,
        options.publicOnly ? eq(eventsTable.isPublic, true) : undefined,
        options.activeOnly ? eq(eventsTable.isActive, true) : undefined,
        options.searchQuery ? like(eventsTable.eventName, `%${options.searchQuery}%`) : undefined,
        isNull(eventsTable.deletedAt),
      );

      // 1) count total items (only for pages calculation)
      const [{ count: totalItems }] = await db
        .select({ count: count() })
        .from(eventsTable)
        .where(whereClause);

      // 2) fetch this page of events
      const rows = await db.query.eventsTable.findMany({
        with: {
          organizer: options.withOrganizer ? { columns: { organizerName: true } } : undefined,
          categoryId: { columns: { title: true } },
        },
        where: whereClause,
        orderBy: [desc(eventsTable.createdAt)],
        offset,
        limit,
        columns: {
          eventName: true,
          eventSlug: true,
          eventType: true,
          timezone: true,
          startDate: true,
          endDate: true,
          venueName: true,
          eventFlyer: true,
          createdAt: true,
        },
      });

      // flatten out category & organizer
      const events = rows.map((e) => ({
        ...e,
        category: e.categoryId.title,
        categoryId: undefined,
        organizer: options.withOrganizer ? e.organizer?.organizerName : undefined,
      }));

      // compute total pages
      const totalPages = Math.ceil(totalItems / limit);

      const result = {
        events,
        pagination: {
          currentPage: page,
          itemsPerPage: limit,
          totalPages: totalPages,
        },
      };

      // set the redis cache
      if (shouldCache) {
        try {
          await redis.set(redisKey, JSON.stringify(result), { EX: 60 * 60 * 24 }); // 1 day
        } catch (err) {
          logger.error("Redis SET failed, proceeding without cache", {
            module: "event",
            action: "service:getAll",
            error: err,
          });
        }
      }

      return result;
    } catch (error) {
      logger.error("Error fetching all events:", {
        module: "event",
        action: "service:getAll",
        error: error,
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
          refundPolicy: eventWithRelations.refundPolicy,
          eventName: eventWithRelations.eventName,
          eventSlug: eventWithRelations.eventSlug,
          eventFlyer: eventWithRelations.eventFlyer,
          eventType: eventWithRelations.eventType,
          venueAddress: eventWithRelations.venueAddress,
          venueName: eventWithRelations.venueName,
          isLive: eventWithRelations.isLive,
          organizer: eventWithRelations.organizer
            ? {
                organizerName: eventWithRelations.organizer.organizerName,
                organizerProfileImage: eventWithRelations.organizer.organizerProfileImage,
                organizerEmail: eventWithRelations.organizer.organizerEmail,
                organizerPhone: eventWithRelations.organizer.organizerPhone,
                organizerSlug: eventWithRelations.organizer.organizerSlug,
                organizerBio: eventWithRelations.organizer.organizerBio,
                organizerCoverImage: eventWithRelations.organizer.organizerCoverImage,
                organizerWebsite: eventWithRelations.organizer.organizerWebsite,
              }
            : undefined,
          lineUps: eventWithRelations.lineUps
            ? eventWithRelations.lineUps.map((lineUp) => ({
                id: lineUp.id,
                artistName: lineUp.artistName,
                artistSocial: lineUp.artistSocial,
                artistFlyer: lineUp.artistFlyer,
                performanceOrder: lineUp.performanceOrder,
              }))
            : undefined,
          tickets: eventWithRelations.tickets
            ? eventWithRelations.tickets.map((ticket) => ({
                id: ticket.id,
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
        error: error,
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

        // Handle lineups - update existing or create new ones
        if (event.lineUps) {
          const tasks = event.lineUps.map(async (lineUp) => {
            if (lineUp.id) {
              // Update existing lineup
              return tx
                .update(eventsLineUpTable)
                .set({
                  artistName: lineUp.artistName ?? "",
                  artistSocial: lineUp.artistSocial ?? "",
                  artistFlyer: lineUp.artistFlyer ?? "",
                  performanceOrder: lineUp.performanceOrder ?? 0,
                })
                .where(eq(eventsLineUpTable.id, lineUp.id))
                .returning();
            } else {
              // Create new lineup
              return tx
                .insert(eventsLineUpTable)
                .values({
                  eventId: updatedEvent.id,
                  artistName: lineUp.artistName ?? "",
                  artistSocial: lineUp.artistSocial ?? "",
                  artistFlyer: lineUp.artistFlyer ?? "",
                  performanceOrder: lineUp.performanceOrder ?? 0,
                })
                .returning();
            }
          });
          await Promise.all(tasks);
        }

        // Handle tickets - update existing or create new ones
        if (event.tickets) {
          const tasks = event.tickets.map(async (ticket) => {
            if (ticket.id) {
              // Update existing ticket
              return tx
                .update(eventTicketsTable)
                .set({
                  name: ticket.name,
                  price: ticket.price,
                  quantity: ticket.quantity,
                  startDate: ticket.startDate,
                  endDate: ticket.endDate,
                  minPurchasePower: ticket.minPurchasePower,
                  maxPurchasePower: ticket.maxPurchasePower,
                  description: ticket.description,
                  isActive: ticket.isActive,
                })
                .where(eq(eventTicketsTable.id, ticket.id))
                .returning();
            } else {
              // Validate required fields for new ticket
              if (
                !ticket.name ||
                !ticket.price ||
                !ticket.quantity ||
                !ticket.startDate ||
                !ticket.endDate ||
                !ticket.minPurchasePower ||
                !ticket.maxPurchasePower
              ) {
                throw new Error("Missing required fields for new ticket");
              }

              // Create new ticket
              const newTicket: NewEventTicket = {
                eventId: updatedEvent.id,
                name: ticket.name,
                price: ticket.price,
                quantity: ticket.quantity,
                startDate: ticket.startDate,
                endDate: ticket.endDate,
                minPurchasePower: ticket.minPurchasePower,
                maxPurchasePower: ticket.maxPurchasePower,
                description: ticket.description,
                isActive: ticket.isActive ?? true,
              };
              return tx.insert(eventTicketsTable).values(newTicket).returning();
            }
          });
          await Promise.all(tasks);
        }

        return updatedEvent;
      });

      if (!updatedEvent) {
        return Promise.reject({
          code: StatusCodes.EVENT_NOT_FOUND,
          message: "Event not found",
        });
      }

      await redis.del("events:first10");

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
        error: error,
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
        error: error,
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
