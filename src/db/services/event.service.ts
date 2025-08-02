import logger from "@/lib/logger";
import { db, redis, deleteRedisKeysByPattern } from "../connection";
import { eventsTable, type NewEvent, type UpdateEvent } from "../schema/event/events.db";
import { and, count, desc, eq, gte, isNull, like, lt, sql } from "drizzle-orm";
import StatusCodes from "@/config/status-codes";
import { eventsLineUpTable, type NewEventLineUp, type UpdateEventLineUp } from "@/db/schema";
import { eventTicketsTable, type NewEventTicket, type UpdateEventTicket } from "@/db/schema";
import {
  eventAttachmentsTable,
  EventAttachmentType,
  type NewEventAttachment,
  type UpdateEventAttachment,
} from "@/db/schema";
import { type DBTransaction } from "@/db/schema";

type CreateEventServicePayload = NewEvent & { lineUps?: Omit<NewEventLineUp, "eventId">[] } & {
  tickets?: Omit<NewEventTicket, "eventId" | "sold_quantity">[];
} & {
  attachments?: Omit<NewEventAttachment, "eventId">[];
};
type UpdateEventServicePayload = UpdateEvent & { lineUps?: UpdateEventLineUp[] } & {
  tickets?: UpdateEventTicket[];
} & {
  attachments?: UpdateEventAttachment[];
};

/**
 * Generates a cache key for get all service
 * @param options
 */
function generateGetAllCacheKey(options: {
  page?: number;
  limit?: number;
  searchQuery?: string;
  liveOnly?: boolean;
  publicOnly?: boolean;
  activeOnly?: boolean;
  organizerId?: string;
}) {
  const parts: string[] = ["events"];

  // Add a search query or "all" as default
  parts.push(`q=${options.searchQuery || "all"}`);

  // Add pagination parameters
  parts.push(`p=${options.page || 1}`);
  parts.push(`l=${options.limit || 10}`);

  // Only include filter flags if they're true
  if (options.liveOnly) parts.push("live=1");
  if (options.publicOnly) parts.push("public=1");
  if (options.activeOnly) parts.push("active=1");
  if (options.organizerId) parts.push(`orgId=${options.organizerId}`);

  return parts.join(":");
}

/**
 * Generates a cache key for getBySlug service
 * @param slug Event slug
 * @param options Query options
 */
function generateEventBySlugCacheKey(
  slug: string,
  options: {
    serialize?: boolean;
    withOrganizer?: boolean;
    withLineUps?: boolean;
    withTickets?: boolean;
  },
) {
  const parts: string[] = ["event", `slug=${slug}`];

  // Add option flags
  if (options.serialize) parts.push("serialize=1");
  if (options.withOrganizer) parts.push("org=1");
  if (options.withLineUps) parts.push("lineup=1");
  if (options.withTickets) parts.push("ticket=1");

  return parts.join(":");
}

export namespace EventService {
  /**
   * Invalidate Redis caches related to events
   * @param options Options for invalidating specific caches
   */
  export async function invalidateEventCaches(options?: {
    eventSlug?: string;
    organizerId?: string;
  }) {
    try {
      const tasks: Promise<any>[] = [];

      // Invalidate all events cache
      tasks.push(
        deleteRedisKeysByPattern("events:*").catch((err) => {
          logger.error("Error invalidating events cache", {
            module: "event",
            action: "service:invalidateEventCaches",
            error: err,
          });
        }),
      );

      // Invalidate specific event cache if slug provided
      if (options?.eventSlug) {
        tasks.push(
          deleteRedisKeysByPattern(`event:slug=${options.eventSlug}:*`).catch((err) => {
            logger.error("Error invalidating event by slug cache", {
              module: "event",
              action: "service:invalidateEventCaches",
              eventSlug: options.eventSlug,
              error: err,
            });
          }),
        );
      }

      // Invalidate organizer's total events count cache
      if (options?.organizerId) {
        const organizerEventsCacheKey = `organizer:${options.organizerId}:total_public_events`;
        tasks.push(
          redis.del(organizerEventsCacheKey).catch((err) => {
            logger.error("Error invalidating organizer events count cache", {
              module: "event",
              action: "service:invalidateEventCaches",
              organizerId: options.organizerId,
              error: err,
            });
          }),
        );
      }

      // Execute all cache invalidation tasks
      await Promise.allSettled(tasks);

      logger.info("Event caches invalidated successfully", {
        module: "event",
        action: "service:invalidateEventCaches",
        eventSlug: options?.eventSlug,
        organizerId: options?.organizerId,
      });
    } catch (err) {
      logger.error("Error in cache invalidation", {
        module: "event",
        action: "service:invalidateEventCaches",
        error: err,
      });
      // Don't rethrow to prevent operation failure
    }
  }

  /**
   * Code Snippet to convert latitude and longitude to text
   * function dmsToDecimal(dms) {
   * // Example input: "30°42'31.1\"N"
   * const regex = /(\d+)°(\d+)'([\d.]+)"([NSEW])/;
   * const match = dms.match(regex);
   * if (!match) return null;

   * let [, degrees, minutes, seconds, direction] = match;
   * let decimal = Number(degrees) + Number(minutes) / 60 + Number(seconds) / 3600;
   * if (direction === 'S' || direction === 'W') decimal *= -1;
   * return decimal;
   * }

   * // Usage:
   * const latitude = dmsToDecimal(`30°42'31.1"N`); // 30.708639
   * const longitude = dmsToDecimal(`76°45'12.3"E`); // 76.753417
   *
   * Convert it back
   * function decimalToDms(decimal, type = 'lat') {
   * const abs = Math.abs(decimal);
   * const degrees = Math.floor(abs);
   * const minutesFloat = (abs - degrees) * 60;
   * const minutes = Math.floor(minutesFloat);
   * const seconds = ((minutesFloat - minutes) * 60).toFixed(1);
   * let direction;
   * if (type === 'lat') direction = decimal >= 0 ? 'N' : 'S';
   * else direction = decimal >= 0 ? 'E' : 'W';
   * return `${degrees}°${minutes}'${seconds}"${direction}`;
   * }

   * // Usage:
   * const dmsLat = decimalToDms(30.708639, 'lat'); // "30°42'31.1"N"
   * const dmsLng = decimalToDms(76.753417, 'lng'); // "76°45'12.3"E"
   */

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

        /** This tasks array will insert both lineups and ticket at the same time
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

        if (event.attachments) {
          tasks.push(
            tx.insert(eventAttachmentsTable).values(
              event.attachments.map((attachment) => ({
                type: attachment.type,
                url: attachment.url,
                eventId: newEvent.id,
                createdAt: new Date(),
              })),
            ),
          );
        }

        // 1. Execute all insertion tasks (lineups, tickets, attachments)
        await Promise.all(tasks);

        return newEvent;
      });

      // After transaction is complete, invalidate caches
      try {
        await invalidateEventCaches({
          organizerId: createdEvent.organizerId,
        });

        logger.audit(`Event created: ${createdEvent.id}`, {
          module: "event",
          action: "service:create",
          organizerId: createdEvent.organizerId,
        });
      } catch (err) {
        logger.error("Error invalidating caches", {
          module: "event",
          action: "service:create",
          error: err,
          organizerId: createdEvent.organizerId,
        });
      }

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
      liveOnly: boolean;
      publicOnly: boolean;
      activeOnly: boolean;
      serialize: boolean;
      page: number;
      limit: number;
      searchQuery?: string;
      organizerId?: string;
    } = {
      page: 1,
      limit: 10,
      liveOnly: false,
      publicOnly: true,
      activeOnly: true,
      serialize: true,
    },
  ) {
    try {
      const offset = (options.page - 1) * options.limit;

      const cacheKey = generateGetAllCacheKey({
        page: options.page,
        limit: options.limit,
        searchQuery: options.searchQuery ?? "",
        liveOnly: options.liveOnly,
        publicOnly: options.publicOnly,
        activeOnly: options.activeOnly,
        organizerId: options.organizerId,
      });

      // Check if records exist in the redis cache
      try {
        const cachedEvents = await redis.get(cacheKey);

        if (cachedEvents) {
          logger.info("Fetched events from cache", {
            module: "event",
            action: "service:getAll",
            cacheKey,
          });

          return JSON.parse(cachedEvents);
        }
      } catch (err) {
        logger.warn("Error fetching events from cache, Falling back to DB", {
          module: "event",
          action: "service:getAll",
          error: err,
        });
      }

      const whereClause = and(
        options.publicOnly ? eq(eventsTable.isPublic, true) : undefined,
        options.activeOnly ? eq(eventsTable.isActive, true) : undefined,
        options.searchQuery ? like(eventsTable.name, `%${options.searchQuery}%`) : undefined,
        options.organizerId ? eq(eventsTable.organizerId, options.organizerId) : undefined,
        options.liveOnly ? gte(eventsTable.endDate, new Date()) : undefined,
        isNull(eventsTable.deletedAt),
      );

      const [{ count: totalItems }] = await db
        .select({ count: count() })
        .from(eventsTable)
        .where(whereClause);

      const events = await db.query.eventsTable.findMany({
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
        orderBy: desc(eventsTable.createdAt),
        offset: offset,
        limit: options.limit,
        where: whereClause,
      });

      const result = {
        events,
        pagination: {
          page: options.page,
          limit: options.limit,
          totalPages: Math.ceil(totalItems / options.limit),
          totalItems,
        },
      };

      // set the redis cache (1-day TTL)
      try {
        await redis.set(cacheKey, JSON.stringify(result), "EX", 60 * 60 * 24); // 24 hours
      } catch (err) {
        logger.error("Redis SET failed, proceeding without cache", {
          module: "event",
          action: "service:getAll",
          error: err,
          cacheKey,
        });
      }

      return result;
    } catch (error) {
      logger.error("Error getting all events:", {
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
      withOrganizer?: boolean;
      withLineUps?: boolean;
      withTickets?: boolean;
      serialize?: boolean;
    } = {
      withOrganizer: false,
      withLineUps: false,
      withTickets: false,
      serialize: false,
    },
  ) {
    const cacheKey = generateEventBySlugCacheKey(slug, { ...options });

    try {
      // Try to get from the cache first
      try {
        const cachedEvent = await redis.get(cacheKey);

        if (cachedEvent) {
          return JSON.parse(cachedEvent);
        }
      } catch (err) {
        logger.warn("Error fetching event from cache, Falling back to DB", {
          module: "event",
          action: "service:getBySlug",
          error: err,
          slug,
          cacheKey,
        });
      }

      const whereClause = and(eq(eventsTable.slug, slug), isNull(eventsTable.deletedAt));

      const event = await db.query.eventsTable.findFirst({
        columns: options.serialize
          ? {
              id: true,
              serialNumber: true,
              name: true,
              slug: true,
              type: true,
              timezone: true,
              startDate: true,
              endDate: true,
              openTime: true,
              venueName: true,
              venueAddress: true,
              description: true,
              flyer: true,
              refundPolicy: true,
            }
          : undefined,
        with: {
          category: {
            columns: {
              title: true,
            },
          },
          organizer: options?.withOrganizer
            ? {
                columns: options.serialize
                  ? {
                      id: true,
                      name: true,
                      email: true,
                      phone: true,
                      profileImage: true,
                      slug: true,
                    }
                  : undefined,
              }
            : undefined,
          attachments: {
            columns: options?.serialize
              ? {
                  url: true,
                  type: true,
                }
              : undefined,
            where: isNull(eventAttachmentsTable.deletedAt),
          },
          lineUps: options?.withLineUps
            ? {
                columns: options?.serialize
                  ? {
                      artistName: true,
                      artistSocial: true,
                      artistFlyer: true,
                      performanceOrder: true,
                    }
                  : undefined,
                where: isNull(eventsLineUpTable.deletedAt),
              }
            : undefined,
          tickets: options?.withTickets
            ? {
                columns: options?.serialize
                  ? {
                      id: true,
                      name: true,
                      description: true,
                      price: true,
                      quantity: true,
                      soldQuantity: true,
                      startDate: true,
                      endDate: true,
                      minPurchasePower: true,
                      maxPurchasePower: true,
                    }
                  : undefined,
                extras: {
                  isPasswordProtected: sql<boolean>`${eventTicketsTable.password} IS NOT NULL`.as(
                    "isPasswordProtected",
                  ),
                },
                where: and(
                  isNull(eventTicketsTable.deletedAt),
                  options.serialize ? eq(eventTicketsTable.isActive, true) : undefined,
                ),
              }
            : undefined,
        },
        where: whereClause,
      });

      if (!event) {
        return null;
      }

      let organizerTotalEvents = 0;

      if (options?.withOrganizer) {
        const [{ count: totalItems }] = await db
          .select({ count: count() })
          .from(eventsTable)
          .where(
            and(
              eq(eventsTable.organizerId, event.organizer.id),
              eq(eventsTable.isPublic, true),
              isNull(eventsTable.deletedAt),
            ),
          );

        organizerTotalEvents = totalItems;
      }

      const transformedEvent = {
        ...event,
        category: event.category?.title ?? "",
        tickets: options?.withTickets ? event.tickets : undefined,
        organizer: {
          ...event.organizer,
          totalEvents: organizerTotalEvents ?? 0,
        },
      };

      // Set event to redis cache with 24-hour TTL
      try {
        await redis.set(cacheKey, JSON.stringify(transformedEvent), "EX", 60 * 60 * 24);
      } catch (err) {
        logger.error("Error setting event to cache", {
          module: "event",
          action: "service:getBySlug",
          error: err,
          slug,
          cacheKey,
        });
      }

      return transformedEvent;
    } catch (error) {
      logger.error("Error getting event by slug:", {
        module: "event",
        action: "service:getBySlug",
        error: error,
        slug,
      });
      throw error;
    }
  }

  /**
   * This is used in the organizer side to get all events by organizer id.
   * We'll send extra sensitive data in this
   * @param organizerId - The id of the organizer
   * @param options - The options for the query
   */
  export async function getAllByOrganizerId(
    organizerId: string,
    options: {
      serialize?: boolean;
      page?: number;
      limit?: number;
      searchQuery?: string;
      filter?: "upcoming" | "current" | "deactivated" | "past" | "all";
    } = {
      page: 1,
      limit: 10,
      filter: "all",
    },
  ) {
    try {
      const page = (options?.page ?? 1) - 1;
      const limit = options?.limit ?? 10;
      const offset = page * limit;
      const now = new Date();

      const upcomingFilterClause = and(
        gte(eventsTable.startDate, now),
        eq(eventsTable.isActive, true),
      );
      const currentFilterClause = and(
        eq(eventsTable.isActive, true),
        gte(eventsTable.endDate, now),
      );
      const deactivatedFilterClause = eq(eventsTable.isActive, false);
      const pastFilterClause = and(
        eq(eventsTable.isActive, true),
        lt(eventsTable.startDate, now),
        lt(eventsTable.endDate, now),
      );

      // Build the where clause based on a filter
      let filterClause;
      switch (options.filter) {
        case "upcoming":
          filterClause = upcomingFilterClause;
          break;
        case "current":
          filterClause = currentFilterClause;
          break;
        case "deactivated":
          filterClause = deactivatedFilterClause;
          break;
        case "past":
          filterClause = pastFilterClause;
          break;
        default: // "all"
          filterClause = undefined;
      }

      const whereClause = and(
        eq(eventsTable.organizerId, organizerId),
        options.searchQuery ? like(eventsTable.name, `%${options.searchQuery}%`) : undefined,
        isNull(eventsTable.deletedAt),
        filterClause,
      );

      // total events count
      const [{ count: totalItems }] = await db
        .select({ count: count() })
        .from(eventsTable)
        .where(whereClause);

      // upcoming events count
      const [{ count: upcomingEventsCount }] = await db
        .select({ count: count() })
        .from(eventsTable)
        .where(
          and(
            upcomingFilterClause,
            eq(eventsTable.organizerId, organizerId),
            isNull(eventsTable.deletedAt),
          ),
        );

      // current events count
      const [{ count: currentEventsCount }] = await db
        .select({ count: count() })
        .from(eventsTable)
        .where(
          and(
            currentFilterClause,
            eq(eventsTable.organizerId, organizerId),
            isNull(eventsTable.deletedAt),
          ),
        );

      // deactivated events count
      const [{ count: deactivatedEventsCount }] = await db
        .select({ count: count() })
        .from(eventsTable)
        .where(
          and(
            deactivatedFilterClause,
            eq(eventsTable.organizerId, organizerId),
            isNull(eventsTable.deletedAt),
          ),
        );

      // past events count
      const [{ count: pastEventsCount }] = await db
        .select({ count: count() })
        .from(eventsTable)
        .where(
          and(
            pastFilterClause,
            eq(eventsTable.organizerId, organizerId),
            isNull(eventsTable.deletedAt),
          ),
        );

      const events = await db.query.eventsTable.findMany({
        columns: options?.serialize
          ? {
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
              updatedAt: true,
              isActive: true,
              stats: true,
              isPublic: true,
            }
          : undefined,
        with: {
          tickets: {
            columns: {
              quantity: true,
              soldQuantity: true,
            },
          },
        },
        where: whereClause,
        orderBy: desc(eventsTable.startDate),
        offset: offset,
        limit: limit,
      });

      const transformedEvents = events.map((event) => {
        // Determine event status based on the same logic used for filtering
        let status: "upcoming" | "current" | "deactivated" | "past";

        if (!event.isActive) {
          status = "deactivated";
        } else if (event.startDate >= now) {
          status = "upcoming";
        } else if (event.startDate <= now && event.endDate >= now) {
          status = "current";
        } else {
          status = "past";
        }

        return {
          ...event,
          status,
          totalOrganizerEarnings: event?.stats?.totalOrganizerEarnings || 0,
          totalSoldTickets: event?.stats?.totalTicketsSold || 0,
          totalTickets: event?.stats?.totalTicketsAmount || 0,
          stats: undefined, // Remove stats
          tickets: undefined, // Remove the ticket array since we only needed it for calculation
        };
      });

      return {
        events: transformedEvents || [],
        counts: {
          upcomingEventsCount,
          currentEventsCount,
          deactivatedEventsCount,
          pastEventsCount,
          draftEventsCount: 0,
          totalEventsCount: totalItems,
        },
        pagination: {
          page,
          limit,
          totalPages: Math.ceil(totalItems / limit),
          totalItems,
        },
      };
    } catch (err) {
      logger.error("Error getting events by organizer id:", {
        module: "event",
        action: "service:getByOrganizerId",
        error: err,
        organizerId,
      });
      throw err;
    }
  }

  /**
   * Get an event by its ID
   *
   * This is used in the organizer side to get event details. This will contain
   * extra sensitive data in the future.
   *
   * @param id - The ID of the event
   * @param options - Config query
   */
  export async function getById(
    id: string,
    options?: { serialize?: boolean; withTickets?: boolean },
  ) {
    try {
      const event = await db.query.eventsTable.findFirst({
        columns: options?.serialize
          ? {
              id: true,
              name: true,
              venueName: true,
              venueAddress: true,
              slug: true,
              description: true,
              openTime: true,
              startDate: true,
              endDate: true,
              timezone: true,
              isActive: true,
              flyer: true,
              refundPolicy: true,
              stats: true,
            }
          : undefined,
        with: {
          tickets: options?.withTickets
            ? {
                columns: options?.serialize
                  ? {
                      id: true,
                      name: true,
                      price: true,
                      quantity: true,
                      soldQuantity: true,
                      startDate: true,
                      endDate: true,
                      isActive: true,
                      minPurchasePower: true,
                      maxPurchasePower: true,
                      description: true,
                    }
                  : undefined,
                extras: {
                  isPasswordProtected: sql<boolean>`${eventTicketsTable.password} IS NOT NULL`.as(
                    "isPasswordProtected",
                  ),
                },
              }
            : undefined,
        },
        where: and(eq(eventsTable.id, id), isNull(eventsTable.deletedAt)),
      });

      return {
        ...event,
        stats: options?.serialize
          ? {
              ...event?.stats,
              totalPlatformEarnings: undefined,
            }
          : { ...event?.stats },
      };
    } catch (err) {
      logger.error("Error getting event by id:", {
        module: "event",
        action: "service:getById",
        error: err,
        eventId: id,
      });

      throw err;
    }
  }

  /**
   * @description Update an event
   *
   * @param slug - The slug of the event
   * @param event - The event to update
   * @param options - Options for query
   * @returns The updated event
   */
  export async function updateBySlug(
    slug: string,
    event: UpdateEventServicePayload,
    options?: {
      /**
       * Transaction instance
       */
      tx: DBTransaction;
    },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;

      const updatedEvent = await queryBuilder.transaction(async (tx) => {
        const [updatedEvent] = await tx
          .update(eventsTable)
          .set({
            ...event,
            // only update provided stats
            ...(event.stats && {
              stats: sql`COALESCE(${eventsTable.stats}, '{}'::jsonb) || ${JSON.stringify(event.stats)}::jsonb`,
            }),
          })
          .where(eq(eventsTable.slug, slug))
          .returning();

        // if we have end date then check if it's greater than the start date
        if (updatedEvent?.endDate < updatedEvent?.startDate) {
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

        // Handle ticket - update existing or create new ones
        if (event.tickets) {
          const tasks = event.tickets.map(async (ticket) => {
            if (ticket?.id) {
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

        if (event.attachments) {
          const tasks = event.attachments.map(async (attachment) => {
            if (attachment.id) {
              return tx
                .update(eventAttachmentsTable)
                .set({
                  type: attachment.type ?? EventAttachmentType.IMAGE,
                  url: attachment.url ?? "",
                  updatedAt: new Date(),
                })
                .where(eq(eventAttachmentsTable.id, attachment.id))
                .returning();
            } else {
              return tx
                .insert(eventAttachmentsTable)
                .values({
                  type: attachment.type ?? EventAttachmentType.IMAGE,
                  url: attachment.url ?? "",
                  eventId: updatedEvent.id,
                  createdAt: new Date(),
                })
                .returning();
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

      try {
        await invalidateEventCaches({
          eventSlug: updatedEvent.slug,
          organizerId: event.organizerId,
        });
      } catch (error) {
        logger.error("Error updating event:", {
          module: "event",
          action: "service:update",
          error: error,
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
        .where(and(eq(eventsTable.slug, slug), isNull(eventsTable.deletedAt)))
        .returning();

      if (!deletedEvent.length) {
        return Promise.reject({
          code: StatusCodes.EVENT_NOT_FOUND,
          message: "Event not found",
        });
      }

      await invalidateEventCaches({
        organizerId: deletedEvent[0].organizerId,
      });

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

  /**
   * Retrieves the total count of events associated with a specific organizer ID.
   *
   * @param {string} organizerId - The unique identifier of the organizer whose events are being counted.
   */
  export async function getEventCountByOrganizerId(organizerId: string) {
    try {
      const [{ count: totalEvents }] = await db
        .select({ count: count() })
        .from(eventsTable)
        .where(eq(eventsTable.organizerId, organizerId));

      return totalEvents;
    } catch (err) {
      logger.error("Error getting event count by organizer id:", {
        module: "event",
        action: "service:getEventCountByOrganizerId",
        error: err,
        organizerId,
      });

      throw err;
    }
  }
}
