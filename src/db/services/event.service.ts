import logger from "@/lib/logger";
import { db, redis, deleteRedisKeysByPattern } from "../connection";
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
import {
  type EventAttachment,
  eventAttachmentsTable,
  EventAttachmentType,
  type NewEventAttachment,
  type UpdateEventAttachment,
} from "../schema/event/event_attachments.db";
import { OrganizerService } from "./organizer.service";

type CreateEventServicePayload = NewEvent & { lineUps?: Omit<NewEventLineUp, "eventId">[] } & {
  tickets?: Omit<NewEventTicket, "eventId" | "currentQuantity">[];
} & {
  attachments?: Omit<NewEventAttachment, "eventId">[];
};
type UpdateEventServicePayload = UpdateEvent & { lineUps?: UpdateEventLineUp[] } & {
  tickets?: UpdateEventTicket[];
} & {
  attachments?: UpdateEventAttachment[];
};
type EventWithRelations = Event & {
  organizer?: Organizer & { totalEvents?: number };
  lineUps?: EventLineUp[];
  tickets?: EventTicket[];
  attachments?: EventAttachment[];
  category?: string;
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
   * @description Serializes an event object to a more readable format
   * @param event The event object to serialize
   */
  export function serializeEvent(event: EventWithRelations) {
    return {
      category: event?.category,
      country: event.country,
      createdAt: event.createdAt,
      currency: event.currency,
      startDate: event.startDate,
      endDate: event.endDate,
      description: event.eventDescription,
      refundPolicy: event.refundPolicy,
      name: event.eventName,
      slug: event.eventSlug,
      flyer: event.eventFlyer,
      type: event.eventType,
      venueAddress: event.venueAddress,
      venueName: event.venueName,
      isLive: event.isLive,
      attachments: event?.attachments?.map((attachment) => ({
        attachmentType: attachment.attachmentType,
        attachmentUrl: attachment.attachmentUrl,
      })),
      organizer: event.organizer
        ? {
            ...OrganizerService.eventInfoSerialize(event.organizer),
            totalEvents: event.organizer.totalEvents,
          }
        : undefined,
      lineUps: event.lineUps
        ? event.lineUps.map((lineUp) => ({
            artistName: lineUp.artistName,
            artistSocial: lineUp.artistSocial,
            artistFlyer: lineUp.artistFlyer,
            performanceOrder: lineUp.performanceOrder,
          }))
        : undefined,
      tickets: event.tickets
        ? event.tickets.map((ticket) => ({
            id: ticket.id,
            name: ticket.name,
            price: ticket.price,
            startDate: ticket.startDate,
            endDate: ticket.endDate,
            minPurchasePower: ticket.minPurchasePower,
            maxPurchasePower: ticket.maxPurchasePower,
            description: ticket.description,
            availableTickets: ticket.currentQuantity,
            soldTickets: ticket.quantity - ticket.currentQuantity,
            isPasswordProtected: !!ticket.password,
          }))
        : undefined,
    };
  }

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
                currentQuantity: ticket.quantity,
                createdAt: new Date(),
              })),
            ),
          );
        }

        if (event.attachments) {
          tasks.push(
            tx.insert(eventAttachmentsTable).values(
              event.attachments.map((attachment) => ({
                attachmentType: attachment.attachmentType,
                attachmentUrl: attachment.attachmentUrl,
                eventId: newEvent.id,
                createdAt: new Date(),
              })),
            ),
          );
        }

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
        options.liveOnly ? eq(eventsTable.isLive, true) : undefined,
        options.publicOnly ? eq(eventsTable.isPublic, true) : undefined,
        options.activeOnly ? eq(eventsTable.isActive, true) : undefined,
        options.searchQuery ? like(eventsTable.eventName, `%${options.searchQuery}%`) : undefined,
        options.organizerId ? eq(eventsTable.organizerId, options.organizerId) : undefined,
        isNull(eventsTable.deletedAt),
      );

      const [{ count: totalItems }] = await db
        .select({ count: count() })
        .from(eventsTable)
        .where(whereClause);

      const events = await db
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
        .from(eventsTable)
        .leftJoin(eventCategoryTable, eq(eventsTable.categoryId, eventCategoryTable.id))
        .where(whereClause)
        .orderBy(desc(eventsTable.createdAt))
        .offset(offset)
        .limit(options.limit);

      const result = {
        events,
        pagination: {
          page: options.page,
          limit: options.limit,
          totalPages: Math.ceil(totalItems / options.limit),
        },
      };

      // set the redis cache (1-day TTL)
      try {
        await redis.set(cacheKey, JSON.stringify(result), { EX: 60 * 60 * 24 }); // 24 hours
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
    } = {
      withOrganizer: false,
      withLineUps: true,
      withTickets: true,
    },
  ): Promise<EventWithRelations | null> {
    const cacheKey = generateEventBySlugCacheKey(slug, { serialize: false, ...options });

    try {
      // Try to get from cache first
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

      // First get the event with organizer and category info
      const [event] = await db
        .select({
          id: eventsTable.id,
          serialNumber: eventsTable.serialNumber,
          organizerId: eventsTable.organizerId,
          eventName: eventsTable.eventName,
          eventSlug: eventsTable.eventSlug,
          eventType: eventsTable.eventType,
          timezone: eventsTable.timezone,
          startDate: eventsTable.startDate,
          endDate: eventsTable.endDate,
          openTime: eventsTable.openTime,
          categoryId: eventsTable.categoryId,
          venueName: eventsTable.venueName,
          venueAddress: eventsTable.venueAddress,
          eventDescription: eventsTable.eventDescription,
          eventFlyer: eventsTable.eventFlyer,
          refundPolicy: eventsTable.refundPolicy,
          currency: eventsTable.currency,
          country: eventsTable.country,
          isLive: eventsTable.isLive,
          isShowAttendee: eventsTable.isShowAttendee,
          isPublic: eventsTable.isPublic,
          isActive: eventsTable.isActive,
          createdAt: eventsTable.createdAt,
          updatedAt: eventsTable.updatedAt,
          deletedAt: eventsTable.deletedAt,
          category: eventCategoryTable.title,
          ...(options.withOrganizer
            ? {
                organizerName: organizersTable.organizerName,
                organizerProfileImage: organizersTable.organizerProfileImage,
                organizerEmail: organizersTable.organizerEmail,
                organizerPhone: organizersTable.organizerPhone,
                organizerSlug: organizersTable.organizerSlug,
                organizerBio: organizersTable.organizerBio,
                organizerCoverImage: organizersTable.organizerCoverImage,
                organizerWebsite: organizersTable.organizerWebsite,
                organizerCreatedAt: organizersTable.createdAt,
                organizerUpdatedAt: organizersTable.updatedAt,
                organizerUserId: organizersTable.userId,
                organizerStripeAccountId: organizersTable.stripeAccountId,
                organizerIsStripeOnboarded: organizersTable.isStripeOnboarded,
              }
            : {}),
        })
        .from(eventsTable)
        .leftJoin(organizersTable, eq(eventsTable.organizerId, organizersTable.id))
        .leftJoin(eventCategoryTable, eq(eventsTable.categoryId, eventCategoryTable.id))
        .where(and(eq(eventsTable.eventSlug, slug), isNull(eventsTable.deletedAt)));

      if (!event) {
        return null;
      }

      // If we have no category, set it to empty string
      const eventWithRelations: EventWithRelations = { ...event, category: event.category ?? "" };

      // Get attachments
      eventWithRelations.attachments = await db
        .select()
        .from(eventAttachmentsTable)
        .where(eq(eventAttachmentsTable.eventId, event.id));

      // If we need an organizer, get total events count
      if (options.withOrganizer) {
        const organizerEventsCacheKey = `organizer:${event.organizerId}:total_public_events`;
        let totalEvents: number;

        try {
          const cachedCount = await redis.get(organizerEventsCacheKey);
          if (cachedCount) {
            totalEvents = parseInt(cachedCount);
          } else {
            // If not in cache, calculate and cache it
            const [{ count: eventCount }] = await db
              .select({ count: count() })
              .from(eventsTable)
              .where(
                and(
                  eq(eventsTable.organizerId, event.organizerId),
                  eq(eventsTable.isPublic, true),
                  isNull(eventsTable.deletedAt),
                ),
              );

            totalEvents = eventCount;
            // Cache for 24 hours
            await redis.set(organizerEventsCacheKey, totalEvents.toString(), { EX: 60 * 60 * 24 });
          }
        } catch (err) {
          logger.error("Error getting organizer events count from cache", {
            module: "event",
            action: "service:getBySlug",
            error: err,
            organizerId: event.organizerId,
          });
          // Fallback to direct count if cache fails
          const [{ count: eventCount }] = await db
            .select({ count: count() })
            .from(eventsTable)
            .where(
              and(
                eq(eventsTable.organizerId, event.organizerId),
                eq(eventsTable.isPublic, true),
                isNull(eventsTable.deletedAt),
              ),
            );
          totalEvents = eventCount;
        }

        eventWithRelations.organizer = {
          id: event.organizerId,
          createdAt: event.organizerCreatedAt as Date,
          updatedAt: event.organizerUpdatedAt as Date,
          userId: event.organizerUserId as string,
          organizerName: event.organizerName as string,
          stripeAccountId: event.organizerStripeAccountId as string,
          organizerProfileImage: event.organizerProfileImage as string | null,
          organizerCoverImage: event.organizerCoverImage as string | null,
          organizerEmail: event.organizerEmail as string,
          organizerPhone: event.organizerPhone as string,
          organizerSlug: event.organizerSlug as string,
          organizerBio: event.organizerBio as string | null,
          organizerWebsite: event.organizerWebsite as string | null,
          isStripeOnboarded: event.organizerIsStripeOnboarded as boolean,
          totalEvents,
        };
      }

      // If we need lineups, fetch them
      if (options.withLineUps) {
        eventWithRelations.lineUps = await db
          .select()
          .from(eventsLineUpTable)
          .where(and(eq(eventsLineUpTable.eventId, event.id), isNull(eventsLineUpTable.deletedAt)));
      }

      if (options.withTickets) {
        eventWithRelations.tickets = await db
          .select()
          .from(eventTicketsTable)
          .where(and(eq(eventTicketsTable.eventId, event.id), isNull(eventTicketsTable.deletedAt)));
      }

      // Set event to redis cache with 24-hour TTL
      try {
        await redis.set(cacheKey, JSON.stringify(eventWithRelations), {
          EX: 60 * 60 * 24,
        });
      } catch (err) {
        logger.error("Error setting event to cache", {
          module: "event",
          action: "service:getBySlug",
          error: err,
          slug,
          cacheKey,
        });
      }

      return eventWithRelations;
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

  export async function getSerializedBySlug(slug: string) {
    try {
      const cacheKey = generateEventBySlugCacheKey(slug, {
        serialize: true,
        withOrganizer: true,
        withLineUps: true,
        withTickets: true,
      });

      try {
        const cached = await redis.get(cacheKey);
        if (cached) {
          logger.info("Fetched serialized event from cache", {
            module: "event",
            action: "service:getSerializedBySlug",
            cacheKey,
          });
          return JSON.parse(cached);
        }
      } catch (err) {
        logger.warn("Error fetching serialized event from cache, falling back", {
          module: "event",
          action: "service:getSerializedBySlug",
          error: err,
          slug,
          cacheKey,
        });
      }

      const event = await getBySlug(slug, {
        withLineUps: true,
        withOrganizer: true,
        withTickets: true,
      });

      if (!event) {
        return null;
      }

      try {
        await redis.set(cacheKey, JSON.stringify(serializeEvent(event)), {
          EX: 60 * 60 * 24, // 24h TTL
        });
      } catch (err) {
        logger.error("Error setting serialized event to cache", {
          module: "event",
          action: "service:getSerializedBySlug",
          error: err,
          slug,
          cacheKey,
        });
      }

      return serializeEvent(event);
    } catch (err) {
      logger.error("Error getting event by slug:", {
        module: "event",
        action: "service:getSerializedBySlug",
        error: err,
        slug,
      });

      throw err;
    }
  }

  /**
   * This is used in organizer side to get all events by organizer id.
   * We'll send extra sensitive data in this
   * @param organizerId - The id of the organizer
   * @param options - The options for the query
   */
  export async function getAllByOrganizerId(
    organizerId: string,
    options: { serialize?: boolean; page: number; limit: number; searchQuery?: string },
  ) {
    try {
      const offset = (options.page - 1) * options.limit;

      const whereClause = and(
        eq(eventsTable.organizerId, organizerId),
        options.searchQuery ? like(eventsTable.eventName, `%${options.searchQuery}%`) : undefined,
        isNull(eventsTable.deletedAt),
      );

      const [{ count: totalItems }] = await db
        .select({ count: count() })
        .from(eventsTable)
        .where(whereClause);

      const events = await db
        .select({
          ...(options?.serialize
            ? {
                id: eventsTable.id,
                name: eventsTable.eventName,
                slug: eventsTable.eventSlug,
                type: eventsTable.eventType,
                timezone: eventsTable.timezone,
                startDate: eventsTable.startDate,
                endDate: eventsTable.endDate,
                venueName: eventsTable.venueName,
                flyer: eventsTable.eventFlyer,
                createdAt: eventsTable.createdAt,
                isLive: eventsTable.isLive,
                isActive: eventsTable.isActive,
                isPublic: eventsTable.isPublic,
              }
            : undefined),
        })
        .from(eventsTable)
        .where(whereClause)
        .orderBy(desc(eventsTable.createdAt))
        .offset(offset)
        .limit(options.limit);

      return {
        events: events || [],
        pagination: {
          page: options.page,
          limit: options.limit,
          totalPages: Math.ceil(totalItems / options.limit),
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
   */
  export async function getById(id: string) {
    try {
      const [event] = await db
        .select({
          id: eventsTable.id,
          name: eventsTable.eventName,
          venue: eventsTable.venueName,
          venueAddress: eventsTable.venueAddress,
          slug: eventsTable.eventSlug,
          description: eventsTable.eventDescription,
          openTime: eventsTable.openTime,
          startDate: eventsTable.startDate,
          isActive: eventsTable.isActive,
        })
        .from(eventsTable)
        .where(and(eq(eventsTable.id, id), isNull(eventsTable.deletedAt)));

      return event;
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

        // Handle ticket - update existing or create new ones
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
                  currentQuantity: ticket.currentQuantity,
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
                currentQuantity: ticket.quantity,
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
                  attachmentType: attachment.attachmentType ?? EventAttachmentType.IMAGE,
                  attachmentUrl: attachment.attachmentUrl ?? "",
                  updatedAt: new Date(),
                })
                .where(eq(eventAttachmentsTable.id, attachment.id))
                .returning();
            } else {
              return tx
                .insert(eventAttachmentsTable)
                .values({
                  attachmentType: attachment.attachmentType ?? EventAttachmentType.IMAGE,
                  attachmentUrl: attachment.attachmentUrl ?? "",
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
          eventSlug: updatedEvent.eventSlug,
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
        .where(and(eq(eventsTable.eventSlug, slug), isNull(eventsTable.deletedAt)))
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
}
