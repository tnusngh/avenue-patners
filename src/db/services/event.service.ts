import logger from "@/lib/logger";
import { db } from "../connection";
import {
  eventsTable,
  type EventStats,
  EventStatus,
  type NewEvent,
  type UpdateEvent,
} from "../schema/event/events.db";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNull,
  lt,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import StatusCodes from "@/config/status-codes";
import {
  type DBTransaction,
  eventAttachmentsTable,
  EventAttachmentType,
  eventsLineUpTable,
  type EventTicket,
  eventTicketsTable,
  eventTicketTransactionTable,
  type NewEventAttachment,
  type NewEventLineUp,
  type NewEventTicket,
  TransactionStatus,
  type UpdateEventAttachment,
  type UpdateEventLineUp,
  type UpdateEventTicket,
} from "@/db/schema";

import { PermissionKey } from "@/constants/permissions";
import { RBACService } from "./rbac.service";
import { OrganizerService } from "./organizer.service";
import { hash } from "bcrypt";
import { UserRole } from "../schema/user/users.db";
import { fromZonedTime } from "date-fns-tz";
import { notEqual } from "node:assert";

type CreateEventServicePayload = NewEvent & { lineUps?: Omit<NewEventLineUp, "eventId">[] } & {
  tickets?: Omit<NewEventTicket, "eventId" | "sold_quantity">[];
} & {
  attachments?: Omit<NewEventAttachment, "eventId">[];
};
type UpdateEventServicePayload = UpdateEvent & { lineUps?: UpdateEventLineUp[] } & {
  tickets?: (UpdateEventTicket & { isPasswordProtected?: boolean })[];
} & {
  attachments?: UpdateEventAttachment[];
};

async function _updateEvent(
  whereCondition: SQL,
  event: UpdateEventServicePayload,
  options?: {
    tx: DBTransaction;
  },
) {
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
      .where(whereCondition)
      .returning();

    /** This tasks array will update/insert lineups, tickets and attachments at the same time
     * instead of waiting for each other to resolve
     */
    const tasks: Promise<any>[] = [];

    // Handle lineups - update existing or create new ones
    if (event.lineUps) {
      const lineUpTasks = event.lineUps.map(async (lineUp) => {
        if (lineUp.id) {
          // Update existing lineup
          return tx
            .update(eventsLineUpTable)
            .set({
              artistName: lineUp.artistName,
              artistSocial: lineUp.artistSocial,
              artistFlyer: lineUp.artistFlyer,
              performanceOrder: lineUp.performanceOrder ?? 0,
              performanceTime: lineUp.performanceTime,
            })
            .where(eq(eventsLineUpTable.id, lineUp.id))
            .returning();
        } else {
          // Create new lineup
          return tx
            .insert(eventsLineUpTable)
            .values({
              eventId: updatedEvent.id,
              artistName: lineUp.artistName,
              artistSocial: lineUp.artistSocial,
              artistFlyer: lineUp.artistFlyer,
              performanceOrder: lineUp.performanceOrder ?? 0,
              performanceTime: lineUp.performanceTime,
            })
            .returning();
        }
      });
      tasks.push(Promise.all(lineUpTasks).then((results) => results.flat()));
    }

    // Handle ticket - update existing or create new ones
    if (event.tickets) {
      const ticketTasks = event.tickets.map(async (ticket) => {
        const hashedPassword = ticket.password ? await hash(ticket.password, 10) : undefined;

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
              minPurchasePower: ticket.minPurchasePower || null,
              maxPurchasePower: ticket.maxPurchasePower,
              description: ticket.description,
              isActive: ticket.isActive,
              isPublic: ticket.isPublic,
              password: ticket.isPasswordProtected
                ? hashedPassword
                : ticket.isPasswordProtected === false
                  ? null
                  : undefined,
              order: ticket.order,
              isDefaultDate: ticket.isDefaultDate,
            })
            .where(eq(eventTicketsTable.id, ticket.id))
            .returning();
        } else {
          // Validate required fields for new ticket
          if (
            !ticket.name ||
            ticket.price === undefined ||
            ticket.price === null ||
            !ticket.quantity
            // !ticket.startDate ||
            // !ticket.endDate ||
            // !ticket.minPurchasePower ||
            // !ticket.maxPurchasePower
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
            isPublic: ticket.isPublic ?? true,
            soldQuantity: 0,
            password: hashedPassword,
            order: ticket.order,
            isDefaultDate: ticket.isDefaultDate ?? false,
          };
          return tx.insert(eventTicketsTable).values(newTicket).returning();
        }
      });
      tasks.push(Promise.all(ticketTasks).then((results) => results.flat()));
    }

    // Handle attachments - update existing or create new ones
    if (event.attachments) {
      const attachmentTasks = event.attachments.map(async (attachment) => {
        if (attachment.id) {
          return tx
            .update(eventAttachmentsTable)
            .set({
              type: attachment.type ?? EventAttachmentType.IMAGE,
              url: attachment.url ?? "",
              updatedAt: new Date(),
              order: attachment.order ?? 0,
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
              order: attachment.order ?? 0,
            })
            .returning();
        }
      });
      tasks.push(Promise.all(attachmentTasks).then((results) => results.flat()));
    }

    const [lineUps, tickets, attachments] = await Promise.all(tasks);

    return {
      ...updatedEvent,
      lineUps,
      tickets: tickets?.map((ticket: EventTicket) => ({
        ...ticket,
        isPasswordProtected: !!ticket.password,
      })),
      attachments,
    };
  });

  return updatedEvent;
}

export namespace EventService {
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

        if (event.lineUps && event.lineUps.length > 0) {
          tasks.push(
            tx
              .insert(eventsLineUpTable)
              .values(
                event.lineUps.map((lineUp) => ({
                  ...lineUp,
                  eventId: newEvent.id,
                  createdAt: new Date(),
                })),
              )
              .returning(),
          );
        }

        if (event.tickets && event.tickets.length > 0) {
          tasks.push(
            tx
              .insert(eventTicketsTable)
              .values(
                event.tickets.map((ticket) => ({
                  ...ticket,
                  eventId: newEvent.id,
                  createdAt: new Date(),
                })),
              )
              .returning(),
          );
        }

        if (event.attachments && event.attachments.length > 0) {
          tasks.push(
            tx
              .insert(eventAttachmentsTable)
              .values(
                event.attachments.map((attachment) => ({
                  type: attachment.type,
                  url: attachment.url,
                  eventId: newEvent.id,
                  order: attachment.order ?? 0,
                  createdAt: new Date(),
                })),
              )
              .returning(),
          );
        }

        const [lineUps, tickets, attachments] = await Promise.all(tasks);

        return {
          ...newEvent,
          lineUps,
          tickets: tickets?.map((ticket: EventTicket) => ({
            ...ticket,
            isPasswordProtected: !!ticket.password,
          })),
          attachments,
        };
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
      page?: number;
      limit?: number;
      searchQuery?: string;
      organizerId?: string;
      withDrafts?: boolean;
      fromDate?: Date;
      toDate?: Date;
      timezone?: string;
      sortBy?: "startDate" | "endDate" | "name" | "createdAt";
      sortOrder?: "asc" | "desc";
      latitude?: number;
      longitude?: number;
      city?: string;
    } = {
      liveOnly: false,
      publicOnly: true,
      activeOnly: true,
      serialize: true,
      withDrafts: false,
    },
  ) {
    try {
      // Convert date range to UTC if timezone is provided
      let fromDateUTC: Date | undefined;
      let toDateUTC: Date | undefined;

      if (options.fromDate && options.timezone) {
        // Convert the local date to UTC in the specified timezone
        fromDateUTC = fromZonedTime(options.fromDate, options.timezone);
      } else if (options.fromDate) {
        fromDateUTC = options.fromDate;
      }

      if (options.toDate && options.timezone) {
        // For toDate, we want to include the entire day, so we add 1 day and convert
        const nextDay = new Date(options.toDate);
        nextDay.setDate(nextDay.getDate() + 1);
        toDateUTC = fromZonedTime(nextDay, options.timezone);
      } else if (options.toDate) {
        // Add one day to include the entire day
        toDateUTC = new Date(options.toDate);
        toDateUTC.setDate(toDateUTC.getDate() + 1);
      }

      // Build location-based search conditions
      const locationConditions: SQL[] = [];

      // City search - search in venue address
      if (options.city) {
        locationConditions.push(ilike(eventsTable.venueAddress, `%${options.city}%`));
      }

      // Radius search using PostGIS - 50 mile radius (~80467 meters)
      if (options.latitude && options.longitude) {
        locationConditions.push(
          sql`${eventsTable.location} IS NOT NULL AND ST_DWithin(
            ${eventsTable.location}::geography, 
            ST_SetSRID(ST_MakePoint(${options.longitude}, ${options.latitude}), 4326)::geography, 
            80467
          )`,
        );
      }

      const whereClause = and(
        options.publicOnly ? eq(eventsTable.isPublic, true) : undefined,
        options.activeOnly ? eq(eventsTable.isActive, true) : undefined,
        options.searchQuery
          ? or(
              ilike(eventsTable.name, `%${options.searchQuery}%`),
              ilike(eventsTable.venueName, `%${options.searchQuery}%`),
              ilike(eventsTable.description, `%${options.searchQuery}%`),
              ilike(eventsTable.venueAddress, `%${options.searchQuery}%`),
            )
          : undefined,
        options.organizerId ? eq(eventsTable.organizerId, options.organizerId) : undefined,
        options.liveOnly ? gte(eventsTable.endDate, new Date()) : undefined,
        !options.withDrafts ? eq(eventsTable.status, EventStatus.PUBLISHED) : undefined,
        options.withDrafts
          ? or(
              eq(eventsTable.status, EventStatus.DRAFT),
              eq(eventsTable.status, EventStatus.PUBLISHED),
            )
          : undefined,
        fromDateUTC ? gte(eventsTable.startDate, fromDateUTC) : undefined,
        toDateUTC ? lt(eventsTable.startDate, toDateUTC) : undefined,
        isNull(eventsTable.deletedAt),
        // Add location conditions
        locationConditions.length > 0 ? and(...locationConditions) : undefined,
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
          timezoneAbbreviation: true,
          startDate: true,
          endDate: true,
          venueName: true,
          flyer: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: (() => {
          const sortBy = options.sortBy || "startDate";
          const sortOrder = options.sortOrder || "asc";

          switch (sortBy) {
            case "startDate":
              return sortOrder === "asc" ? asc(eventsTable.startDate) : desc(eventsTable.startDate);
            case "endDate":
              return sortOrder === "asc" ? asc(eventsTable.endDate) : desc(eventsTable.endDate);
            case "name":
              return sortOrder === "asc" ? asc(eventsTable.name) : desc(eventsTable.name);
            case "createdAt":
              return sortOrder === "asc" ? asc(eventsTable.createdAt) : desc(eventsTable.createdAt);
            default:
              return asc(eventsTable.startDate);
          }
        })(),
        offset: options.page && options.limit ? (options.page - 1) * options.limit : undefined,
        limit: options.page && options.limit ? options.limit : undefined,
        where: whereClause,
      });

      const result = {
        events,
        pagination: {
          page: options.page || 1,
          limit: options.limit || totalItems,
          totalPages: options.page && options.limit ? Math.ceil(totalItems / options.limit) : 1,
          totalItems,
        },
      };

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
      withAttachments?: boolean;
      serialize?: boolean;
    } = {
      withOrganizer: false,
      withLineUps: false,
      withTickets: false,
      withAttachments: false,
      serialize: false,
    },
  ) {
    try {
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
              timezoneAbbreviation: true,
              startDate: true,
              endDate: true,
              openTime: true,
              venueName: true,
              venueAddress: true,
              description: true,
              flyer: true,
              refundPolicy: true,
              isShowAttendee: true,
              stats: true,
              status: true,
              latitude: true,
              longitude: true,
              location: true,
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
                      platformFeePercentage: true,
                      platformFeePerTicket: true,
                    }
                  : undefined,
              }
            : undefined,
          attachments: options?.withAttachments
            ? {
                columns: options?.serialize
                  ? {
                      type: true,
                      url: true,
                      order: true,
                    }
                  : undefined,
                where: isNull(eventAttachmentsTable.deletedAt),
                orderBy: asc(eventAttachmentsTable.order),
              }
            : undefined,
          lineUps: options?.withLineUps
            ? {
                columns: options?.serialize
                  ? {
                      artistName: true,
                      artistSocial: true,
                      artistFlyer: true,
                      performanceOrder: true,
                      performanceTime: true,
                    }
                  : undefined,
                orderBy: asc(eventsLineUpTable.performanceOrder),
                where: isNull(eventsLineUpTable.deletedAt),
              }
            : undefined,
          tickets: options?.withTickets
            ? {
                orderBy: eventTicketsTable.order,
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
                      order: true,
                    }
                  : undefined,
                extras: {
                  isPasswordProtected: sql<boolean>`${eventTicketsTable.password} IS NOT NULL`.as(
                    "isPasswordProtected",
                  ),
                },
                where: and(
                  isNull(eventTicketsTable.deletedAt),
                  options.serialize
                    ? and(
                        eq(eventTicketsTable.isActive, true),
                        eq(eventTicketsTable.isPublic, true),
                      )
                    : undefined,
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
              eq(eventsTable.status, EventStatus.PUBLISHED),
              isNull(eventsTable.deletedAt),
            ),
          );

        organizerTotalEvents = totalItems;
      }

      const transformedEvent = {
        ...event,
        stats: {
          totalTicketsSold: event.stats?.totalTicketsSold ?? 0,
        },
        status: undefined,
        category: event.category?.title ?? "",
        isDraft: event.status === EventStatus.DRAFT,
        tickets: options?.withTickets ? event.tickets : undefined,
        organizer: {
          ...event.organizer,
          totalEvents: organizerTotalEvents ?? 0,
        },
        attachments: options?.withAttachments ? event.attachments : undefined,
      };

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
      filter?: "upcoming" | "deactivated" | "past" | "all" | "drafts";
      sortBy?: "startDate" | "revenue" | "ticketsSold" | "eventName" | "updatedAt";
      sortOrder?: "asc" | "desc";
      userId?: string; // Add userId for RBAC filtering
      userRole?: UserRole; // Add userRole for super admin bypass
    } = {
      filter: "all",
      sortBy: "startDate",
      sortOrder: "desc",
    },
  ) {
    try {
      const now = new Date();

      const upcomingFilterClause = and(
        gte(eventsTable.endDate, now),
        eq(eventsTable.isActive, true),
        eq(eventsTable.status, EventStatus.PUBLISHED),
      );

      const deactivatedFilterClause = and(
        eq(eventsTable.isActive, false),
        eq(eventsTable.status, EventStatus.PUBLISHED),
      );
      const pastFilterClause = and(
        eq(eventsTable.isActive, true),
        lt(eventsTable.startDate, now),
        lt(eventsTable.endDate, now),
        eq(eventsTable.status, EventStatus.PUBLISHED),
      );

      const draftsFilterClause = and(eq(eventsTable.status, EventStatus.DRAFT));

      // Build the where clause based on a filter
      let filterClause;
      switch (options.filter) {
        case "upcoming":
          filterClause = upcomingFilterClause;
          break;
        case "deactivated":
          filterClause = deactivatedFilterClause;
          break;
        case "past":
          filterClause = pastFilterClause;
          break;
        case "drafts":
          filterClause = draftsFilterClause;
          break;
        default: // "all"
          filterClause = eq(eventsTable.status, EventStatus.PUBLISHED);
      }

      // RBAC filtering: Get events the user has access to
      let eventAccessFilter;
      if (options.userId && options.userRole !== UserRole.SUPER_ADMIN) {
        const organizer = await OrganizerService.getById(organizerId);

        if (options.userId === organizer?.userId) {
          eventAccessFilter = undefined;
        } else {
          // Check if user has org-level EVENT_READ permission
          const hasOrgLevelEventRead = await RBACService.userHasAnyPermission({
            userId: options.userId,
            organizerId,
            eventId: null, // null means org-level only
            permissionKeys: [PermissionKey.EVENT_READ, PermissionKey.SYSTEM_ADMIN],
          });

          if (!hasOrgLevelEventRead) {
            // User doesn't have org-level permission, get only events they're assigned to
            // First, get all user's event-specific role assignments
            const userEventAssignments = await db.query.organizerMembersEventsTable.findMany({
              where: (assignments, { and, eq }) =>
                and(
                  eq(assignments.userId, options.userId!),
                  eq(assignments.organizerId, organizerId),
                ),
              with: {
                role: {
                  with: {
                    permissions: true,
                  },
                },
              },
            });

            // Filter to only include assignments where the role has EVENT_READ permission and is active
            const eventIds = userEventAssignments
              .filter((assignment) => {
                return (
                  assignment.role?.state === "active" &&
                  assignment.role?.permissions?.some(
                    (permission) =>
                      permission.state === "active" &&
                      permission.permissionKey === PermissionKey.EVENT_READ,
                  )
                );
              })
              .map((assignment) => assignment.eventId)
              .filter((id): id is string => id !== null);

            if (eventIds.length === 0) {
              // User has no event-specific permissions, return empty result
              return {
                events: [],
                pagination: {
                  page: options.page ?? 1,
                  limit: options.limit ?? 10,
                  totalPages: 0,
                  totalItems: 0,
                },
                counts: {
                  all: 0,
                  upcoming: 0,
                  deactivated: 0,
                  past: 0,
                },
              };
            }

            eventAccessFilter = inArray(eventsTable.id, eventIds);
          }
        }
        // If user has org-level permission, eventAccessFilter remains undefined (access to all events)
      }

      const whereClause = and(
        eq(eventsTable.organizerId, organizerId),
        options.searchQuery
          ? or(
              ilike(eventsTable.name, `%${options.searchQuery}%`),
              ilike(eventsTable.venueName, `%${options.searchQuery}%`),
              ilike(eventsTable.description, `%${options.searchQuery}%`),
              ilike(eventsTable.venueAddress, `%${options.searchQuery}%`),
            )
          : undefined,
        isNull(eventsTable.deletedAt),
        filterClause,
        eventAccessFilter, // Add RBAC filter
      );

      // total events count - use the same filter as the main query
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
            eventAccessFilter, // Add RBAC filter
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
            eventAccessFilter, // Add RBAC filter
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
            eventAccessFilter, // Add RBAC filter
          ),
        );

      const [{ count: draftsEventCount }] = await db
        .select({ count: count() })
        .from(eventsTable)
        .where(
          and(
            draftsFilterClause,
            eq(eventsTable.organizerId, organizerId),
            isNull(eventsTable.deletedAt),
            eventAccessFilter, // Add RBAC filter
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
              timezoneAbbreviation: true,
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
        extras: {
          lastTicketSoldAt: sql<string | null>`(
                SELECT TO_CHAR(MAX(ett.created_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
                FROM "event"."event_ticket_transactions" ett
                WHERE ett.event_id = ${eventsTable.id}
                AND ett.status = 'completed'
              )`.as("lastTicketSoldAt"),
        },
        where: whereClause,
        orderBy: (() => {
          if (!options.sortBy) {
            return desc(eventsTable.startDate); // Default sorting
          }

          switch (options.sortBy) {
            case "startDate":
              return options.sortOrder === "asc"
                ? asc(eventsTable.startDate)
                : desc(eventsTable.startDate);
            case "updatedAt":
              return options.sortOrder === "asc"
                ? asc(eventsTable.updatedAt)
                : desc(eventsTable.updatedAt);
            case "revenue":
              return options.sortOrder === "asc"
                ? asc(sql`COALESCE((${eventsTable.stats}->>'totalOrganizerEarnings')::numeric, 0)`)
                : desc(
                    sql`COALESCE((${eventsTable.stats}->>'totalOrganizerEarnings')::numeric, 0)`,
                  );
            case "ticketsSold":
              return options.sortOrder === "asc"
                ? asc(sql`COALESCE((${eventsTable.stats}->>'totalTicketsSold')::numeric, 0)`)
                : desc(sql`COALESCE((${eventsTable.stats}->>'totalTicketsSold')::numeric, 0)`);
            case "eventName":
              return options.sortOrder === "asc" ? asc(eventsTable.name) : desc(eventsTable.name);
            default:
              return desc(eventsTable.startDate);
          }
        })(),
        offset: options.page && options.limit ? (options.page - 1) * options.limit : undefined,
        limit: options.page && options.limit ? options.limit : undefined,
      });

      const transformedEvents = events.map((event) => {
        // Determine event status based on the same logic used for filtering
        let status: "upcoming" | "current" | "deactivated" | "past";

        if (!event.isActive) {
          status = "deactivated";
        } else if (event?.endDate && event?.endDate >= now) {
          status = "upcoming";
        } else {
          status = "past";
        }

        return {
          ...event,
          status,
          totalOrganizerEarnings: event?.stats?.totalOrganizerEarnings || 0,
          totalSoldTickets: event?.stats?.totalTicketsSold || 0,
          totalTickets: event?.stats?.totalTicketsAmount || 0,
          totalCheckedIn: event?.stats?.totalCheckedIn || 0,
          stats: undefined, // Remove stats
          tickets: undefined, // Remove the ticket array since we only needed it for calculation
        };
      });

      return {
        events: transformedEvents || [],
        counts: {
          upcomingEventsCount,
          deactivatedEventsCount,
          pastEventsCount,
          draftEventsCount: draftsEventCount,
          totalEventsCount: totalItems,
        },
        pagination: {
          page: options.page || 1,
          limit: options.limit || totalItems,
          totalPages: options.page && options.limit ? Math.ceil(totalItems / options.limit) : 1,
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
    options?: {
      serialize?: boolean;
      withTickets?: boolean;
      withLineUps?: boolean;
      withAttachments?: boolean;
      tx?: DBTransaction;
    },
  ) {
    const queryBuilder = options?.tx ?? db;

    try {
      return await queryBuilder.query.eventsTable.findFirst({
        columns: options?.serialize
          ? {
              id: true,
              status: true,
              name: true,
              venueName: true,
              venueAddress: true,
              slug: true,
              description: true,
              openTime: true,
              startDate: true,
              endDate: true,
              timezone: true,
              timezoneAbbreviation: true,
              isActive: true,
              isPublic: true,
              flyer: true,
              refundPolicy: true,
              stats: true,
              type: true,
              isShowAttendee: true,
            }
          : undefined,
        with: {
          tickets: options?.withTickets
            ? {
                where: isNull(eventTicketsTable.deletedAt),
                orderBy: eventTicketsTable.order,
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
                      isPublic: true,
                      minPurchasePower: true,
                      maxPurchasePower: true,
                      description: true,
                      isDefaultDate: true,
                    }
                  : undefined,
                extras: {
                  isPasswordProtected: sql<boolean>`${eventTicketsTable.password} IS NOT NULL`.as(
                    "isPasswordProtected",
                  ),
                },
              }
            : undefined,
          lineUps: options?.withLineUps
            ? {
                where: isNull(eventsLineUpTable.deletedAt),
                orderBy: eventsLineUpTable.performanceOrder,
                columns: options?.serialize
                  ? {
                      id: true,
                      artistName: true,
                      artistSocial: true,
                      artistFlyer: true,
                      performanceOrder: true,
                      performanceTime: true,
                    }
                  : undefined,
              }
            : undefined,
          attachments: options?.withAttachments
            ? {
                where: isNull(eventAttachmentsTable.deletedAt),
                columns: options?.serialize
                  ? {
                      id: true,
                      type: true,
                      url: true,
                      order: true,
                    }
                  : undefined,
                orderBy: asc(eventAttachmentsTable.order),
              }
            : undefined,
          organizer: {
            columns: {
              id: true,
              name: true,
            },
          },
        },
        where: and(eq(eventsTable.id, id), isNull(eventsTable.deletedAt)),
      });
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
      const updatedEvent = await _updateEvent(eq(eventsTable.slug, slug), event, options);

      if (!updatedEvent) {
        return Promise.reject({
          code: StatusCodes.EVENT_NOT_FOUND,
          message: "Event not found",
        });
      }

      logger.audit(`Event updated: ${updatedEvent.id}`, {
        module: "event",
        action: "service:updateBySlug",
        organizerId: updatedEvent.organizerId,
      });

      return updatedEvent;
    } catch (error) {
      logger.error("Error updating event by slug:", {
        module: "event",
        action: "service:updateBySlug",
        error: error,
      });
      throw error;
    }
  }

  /**
   * @description Update an event by ID
   *
   * @param id - The ID of the event
   * @param event - The event data to update
   * @param options - Optional transaction instance
   * @returns The updated event
   */
  export async function updateById(
    id: string,
    event: UpdateEventServicePayload,
    options?: {
      /**
       * Transaction instance
       */
      tx: DBTransaction;
    },
  ) {
    try {
      const updatedEvent = await _updateEvent(eq(eventsTable.id, id), event, options);

      if (!updatedEvent) {
        return Promise.reject({
          code: StatusCodes.EVENT_NOT_FOUND,
          message: "Event not found",
        });
      }

      logger.audit(`Event updated: ${updatedEvent.id}`, {
        module: "event",
        action: "service:updateById",
        organizerId: updatedEvent.organizerId,
      });

      return updatedEvent;
    } catch (error) {
      logger.error("Error updating event by ID:", {
        module: "event",
        action: "service:updateById",
        error: error,
      });
      throw error;
    }
  }

  /**
   * @description Atomically decrement the totalCheckedIn count for an event
   * This prevents race conditions and ensures the count never goes below 0
   *
   * @param slug - The slug of the event
   * @param decrementBy - The amount to decrement by
   * @param options - Optional transaction instance
   * @returns The updated event
   */
  export async function decrementCheckedInCount(
    slug: string,
    decrementBy: number,
    options?: {
      tx: DBTransaction;
    },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;

      const [updatedEvent] = await queryBuilder
        .update(eventsTable)
        .set({
          stats: sql`COALESCE(${eventsTable.stats}, '{}'::jsonb) || jsonb_build_object('totalCheckedIn', GREATEST(COALESCE((${eventsTable.stats}->>'totalCheckedIn')::integer, 0) - ${decrementBy}::integer, 0))`,
          updatedAt: new Date(),
        })
        .where(eq(eventsTable.slug, slug))
        .returning();

      if (!updatedEvent) {
        return Promise.reject({
          code: StatusCodes.EVENT_NOT_FOUND,
          message: "Event not found",
        });
      }

      logger.audit(`Event totalCheckedIn decremented: ${updatedEvent.id} (-${decrementBy})`, {
        module: "event",
        action: "service:decrementCheckedInCount",
        organizerId: updatedEvent.organizerId,
        decrementBy,
      });

      return updatedEvent;
    } catch (error) {
      logger.error("Error decrementing event checked-in count:", {
        module: "event",
        action: "service:decrementCheckedInCount",
        error: error,
        slug,
        decrementBy,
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
   * Hard delete an event by ID
   * @param id - The ID of the event
   */
  export async function hardDeleteById(id: string) {
    try {
      const deletedEvent = await db.transaction(async (tx) => {
        // delete all line-ups
        await tx.delete(eventsLineUpTable).where(eq(eventsLineUpTable.eventId, id));

        // delete all tickets
        await tx.delete(eventTicketsTable).where(eq(eventTicketsTable.eventId, id));

        // delete all attachments
        await tx.delete(eventAttachmentsTable).where(eq(eventAttachmentsTable.eventId, id));

        const [eventToDelete] = await tx
          .delete(eventsTable)
          .where(eq(eventsTable.id, id))
          .returning();

        return eventToDelete;
      });

      logger.audit(`Event hard deleted: ${deletedEvent.id}`, {
        module: "event",
        action: "service:hardDeleteById",
      });

      return deletedEvent;
    } catch (err) {
      logger.error("Error hard deleting event:", {
        module: "event",
        action: "service:hardDeleteById",
        error: err,
        eventId: id,
      });

      throw err;
    }
  }

  /**
   * Retrieves the total count of events associated with a specific organizer ID.
   *
   * @param {string} organizerId - The unique identifier of the organizer whose events are being counted.
   * @param options - extra filters for query
   */
  export async function getEventCountByOrganizerId(
    organizerId: string,
    options?: {
      includingDraft?: boolean;
    },
  ) {
    try {
      const [{ count: totalEvents }] = await db
        .select({ count: count() })
        .from(eventsTable)
        .where(
          and(
            eq(eventsTable.organizerId, organizerId),
            isNull(eventsTable.deletedAt),
            options?.includingDraft
              ? undefined
              : or(
                  eq(eventsTable.status, EventStatus.PUBLISHED),
                  eq(eventsTable.status, EventStatus.CANCELLED),
                ),
          ),
        );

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

  /**
   * Get the latest 5 attendees for an event, filtering only users who have isShowInAttendees set to true
   * @param eventId - The ID of the event
   * @returns Array of attendees with firstName, lastName, and avatarUrl
   */
  export async function getEventAttendees(eventId: string) {
    try {
      const attendees = await db.query.eventTicketTransactionTable.findMany({
        columns: {
          customerId: true,
          createdAt: true,
        },
        with: {
          customer: {
            columns: {
              firstName: true,
              lastName: true,
              avatarUrl: true,
              isShowInAttendees: true,
            },
          },
        },
        where: and(
          eq(eventTicketTransactionTable.eventId, eventId),
          eq(eventTicketTransactionTable.status, TransactionStatus.COMPLETED),
        ),
        orderBy: (transactions, { desc }) => [desc(transactions.createdAt)],
      });

      // Filter out duplicates and users who don't want to be shown in attendees
      const uniqueAttendees = new Map<string, any>();

      for (const transaction of attendees) {
        if (
          transaction.customer &&
          transaction.customer.isShowInAttendees &&
          transaction.customerId &&
          transaction.customer.firstName
        ) {
          const customerId = transaction.customerId;
          if (!uniqueAttendees.has(customerId)) {
            uniqueAttendees.set(customerId, {
              firstName: transaction.customer.firstName,
              lastName: transaction.customer.lastName,
              avatarUrl: transaction.customer.avatarUrl,
            });

            // Stop once we have 5 attendees
            if (uniqueAttendees.size >= 5) {
              break;
            }
          }
        }
      }

      // Return only the first 5 unique attendees
      return Array.from(uniqueAttendees.values()).slice(0, 5);
    } catch (err) {
      logger.error("Error getting event attendees:", {
        module: "event",
        action: "service:getEventAttendees",
        error: err,
        eventId,
      });
      throw err;
    }
  }

  /**
   * @description Atomically increment any stat value for an event
   * This prevents race conditions when multiple operations happen simultaneously
   *
   * @param eventId - The ID of the event
   * @param statKey - The key of the stat to increment
   * @param incrementBy - The amount to increment by
   * @param options - Optional transaction instance
   * @returns The updated event
   */
  export async function incrementStat(
    eventId: string,
    statKey: keyof EventStats,
    incrementBy: number,
    options?: {
      tx: DBTransaction;
    },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;

      const [updatedEvent] = await queryBuilder
        .update(eventsTable)
        .set({
          stats: sql`COALESCE(${eventsTable.stats}, '{}'::jsonb) || jsonb_build_object(${sql.raw(`'${statKey}'`)}, COALESCE((${eventsTable.stats}->>${sql.raw(`'${statKey}'`)})::numeric, 0) + ${incrementBy}::numeric)`,
          updatedAt: new Date(),
        })
        .where(eq(eventsTable.id, eventId))
        .returning();

      logger.audit(`Event stat incremented: ${updatedEvent.id} (${statKey} +${incrementBy})`, {
        module: "event",
        action: "service:incrementStat",
        organizerId: updatedEvent.organizerId,
        eventId,
        statKey,
        incrementBy,
      });

      return updatedEvent;
    } catch (error) {
      logger.error("Error incrementing event stat:", {
        module: "event",
        action: "service:incrementStat",
        error: error,
        eventId,
        statKey,
        incrementBy,
      });
      throw error;
    }
  }

  /**
   * @description Atomically decrement any stat value for an event
   * This prevents race conditions and ensures the count never goes below 0
   *
   * @param eventId - The ID of the event
   * @param statKey - The key of the stat to decrement
   * @param decrementBy - The amount to decrement by
   * @param options - Optional transaction instance
   * @returns The updated event
   */
  export async function decrementStat(
    eventId: string,
    statKey: keyof EventStats,
    decrementBy: number,
    options?: {
      tx: DBTransaction;
    },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;

      const [updatedEvent] = await queryBuilder
        .update(eventsTable)
        .set({
          stats: sql`COALESCE(${eventsTable.stats}, '{}'::jsonb) || jsonb_build_object(${sql.raw(`'${statKey}'`)}, GREATEST(COALESCE((${eventsTable.stats}->>${sql.raw(`'${statKey}'`)})::numeric, 0) - ${decrementBy}::numeric, 0))`,
          updatedAt: new Date(),
        })
        .where(eq(eventsTable.id, eventId))
        .returning();

      logger.audit(`Event stat decremented: ${updatedEvent.id} (${statKey} -${decrementBy})`, {
        module: "event",
        action: "service:decrementStat",
        organizerId: updatedEvent.organizerId,
        eventId,
        statKey,
        decrementBy,
      });

      return updatedEvent;
    } catch (error) {
      logger.error("Error decrementing event stat:", {
        module: "event",
        action: "service:decrementStat",
        error: error,
        eventId,
        statKey,
        decrementBy,
      });
      throw error;
    }
  }
}
