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
import {
  type UpdateEventAttachment,
  type NewEventAttachment,
  eventAttachmentsTable,
  EventAttachmentType,
  type EventAttachment,
} from "../schema/event/event_attachments.db";

type CreateEventServicePayload = NewEvent & { lineUps?: Omit<NewEventLineUp, "eventId">[] } & {
  tickets?: Omit<NewEventTicket, "eventId">[];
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
  if (options.withTickets) parts.push("tickets=1");

  return parts.join(":");
}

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

        // invalidate all redis cache keys for events
        const cacheKeys = await redis.keys("events:*");
        if (cacheKeys.length > 0) {
          await redis.del(cacheKeys);
        }

        return newEvent;
      });

      // Invalidate organizer's total events count cache
      try {
        const organizerEventsCacheKey = `organizer:${createdEvent.organizerId}:total_public_events`;
        await redis.del(organizerEventsCacheKey);
      } catch (err) {
        logger.error("Error invalidating organizer events count cache", {
          module: "event",
          action: "service:create",
          error: err,
          organizerId: createdEvent.organizerId,
        });
      }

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
      liveOnly: boolean;
      publicOnly: boolean;
      activeOnly: boolean;
      serialize: boolean;
      withOrganizer: boolean;
      page: number;
      limit: number;
      searchQuery?: string;
    } = {
      page: 1,
      limit: 10,
      liveOnly: false,
      publicOnly: true,
      activeOnly: true,
      serialize: true,
      withOrganizer: true,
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
        logger.error("Error fetching events from cache, Falling back to DB", {
          module: "event",
          action: "service:getAll",
          error: err,
        });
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
        limit: options.limit,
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
      const totalPages = Math.ceil(totalItems / options.limit);

      const result = {
        events,
        pagination: {
          currentPage: options.page,
          itemsPerPage: options.limit,
          totalPages: totalPages,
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
    const cacheKey = generateEventBySlugCacheKey(slug, options);

    try {
      // Try to get from cache first
      try {
        const cachedEvent = await redis.get(cacheKey);

        if (cachedEvent) {
          return JSON.parse(cachedEvent);
        }
      } catch (err) {
        logger.error("Error fetching event from cache, Falling back to DB", {
          module: "event",
          action: "service:getBySlug",
          error: err,
          slug,
          cacheKey,
        });
      }

      // First get the event
      const [event] = await db
        .select()
        .from(eventsTable)
        .where(and(eq(eventsTable.eventSlug, slug), isNull(eventsTable.deletedAt)));

      const eventWithRelations: EventWithRelations = { ...event };

      const attachments = await db
        .select()
        .from(eventAttachmentsTable)
        .where(eq(eventAttachmentsTable.eventId, event.id));

      eventWithRelations.attachments = attachments;

      // If we need an organizer, fetch it
      if (options.withOrganizer) {
        const [organizer] = await db
          .select()
          .from(organizersTable)
          .where(eq(organizersTable.id, event.organizerId));

        // Get total public events count for this organizer
        const organizerEventsCacheKey = `organizer:${organizer.id}:total_public_events`;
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
                  eq(eventsTable.organizerId, organizer.id),
                  eq(eventsTable.isPublic, true),
                  isNull(eventsTable.deletedAt),
                ),
              );

            totalEvents = eventCount;
            // Cache for 24 hours
            await redis.set(organizerEventsCacheKey, totalEvents.toString(), { EX: 60 * 60 * 24 });
          }
        } catch (err) {
          logger.error("Error handling organizer events count cache", {
            module: "event",
            action: "service:getBySlug",
            error: err,
            organizerId: organizer.id,
          });
          // Fallback to direct count if cache fails
          const [{ count: eventCount }] = await db
            .select({ count: count() })
            .from(eventsTable)
            .where(
              and(
                eq(eventsTable.organizerId, organizer.id),
                eq(eventsTable.isPublic, true),
                isNull(eventsTable.deletedAt),
              ),
            );
          totalEvents = eventCount;
        }

        eventWithRelations.organizer = {
          ...organizer,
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

      const [eventCategory] = await db
        .select()
        .from(eventCategoryTable)
        .where(eq(eventCategoryTable.id, eventWithRelations.categoryId));

      let serializedEvent: any = null;

      // If we need to serialize, only return specific fields
      if (options.serialize) {
        serializedEvent = {
          category: eventCategory.title,
          country: eventWithRelations.country,
          createdAt: eventWithRelations.createdAt,
          currency: eventWithRelations.currency,
          endDate: eventWithRelations.endDate,
          startDate: eventWithRelations.startDate,
          description: eventWithRelations.eventDescription,
          refundPolicy: eventWithRelations.refundPolicy,
          name: eventWithRelations.eventName,
          slug: eventWithRelations.eventSlug,
          flyer: eventWithRelations.eventFlyer,
          type: eventWithRelations.eventType,
          venueAddress: eventWithRelations.venueAddress,
          venueName: eventWithRelations.venueName,
          isLive: eventWithRelations.isLive,
          attachments: eventWithRelations.attachments.map((attachment) => ({
            id: attachment.id,
            attachmentType: attachment.attachmentType,
            attachmentUrl: attachment.attachmentUrl,
          })),
          organizer: eventWithRelations.organizer
            ? {
                name: eventWithRelations.organizer.organizerName,
                avatar: eventWithRelations.organizer.organizerProfileImage,
                email: eventWithRelations.organizer.organizerEmail,
                phone: eventWithRelations.organizer.organizerPhone,
                slug: eventWithRelations.organizer.organizerSlug,
                bio: eventWithRelations.organizer.organizerBio,
                coverImage: eventWithRelations.organizer.organizerCoverImage,
                website: eventWithRelations.organizer.organizerWebsite,
                totalEvents: eventWithRelations.organizer.totalEvents,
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

      // Set event to redis cache with 24-hour TTL
      try {
        const eventData = serializedEvent ?? eventWithRelations;

        await redis.set(cacheKey, JSON.stringify(eventData), { EX: 60 * 60 * 24 }); // 24 hours
      } catch (err) {
        logger.error("Redis SET failed for event, proceeding without cache", {
          module: "event",
          action: "service:getBySlug",
          error: err,
          slug,
        });
      }

      return serializedEvent ?? eventWithRelations;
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
        // Invalidate all event cache keys
        const cacheKeys = await redis.keys("events:*");
        if (cacheKeys.length > 0) {
          await redis.del(cacheKeys);
        }

        // Invalidate individual event from redis
        const singleEventCacheKey = await redis.keys(`event:slug=${updatedEvent.eventSlug}:*`);
        if (singleEventCacheKey.length > 0) {
          await redis.del(singleEventCacheKey);
        }
      } catch (error) {
        logger.error("Error updating event:", {
          module: "event",
          action: "service:update",
          error: error,
        });
      }

      // Invalidate organizer's total events count cache if organizer changed
      if (event.organizerId) {
        try {
          const organizerEventsCacheKey = `organizer:${event.organizerId}:total_public_events`;
          await redis.del(organizerEventsCacheKey);
        } catch (err) {
          logger.error("Error invalidating organizer events count cache", {
            module: "event",
            action: "service:update",
            error: err,
            organizerId: event.organizerId,
          });
        }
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

      // Invalidate all event cache keys
      const cacheKeys = await redis.keys("events:*");
      if (cacheKeys.length > 0) {
        await redis.del(cacheKeys);
      }

      // Invalidate organizer's total events count cache
      try {
        const organizerEventsCacheKey = `organizer:${deletedEvent[0].organizerId}:total_public_events`;
        await redis.del(organizerEventsCacheKey);
      } catch (err) {
        logger.error("Error invalidating organizer events count cache", {
          module: "event",
          action: "service:softDelete",
          error: err,
          organizerId: deletedEvent[0].organizerId,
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
