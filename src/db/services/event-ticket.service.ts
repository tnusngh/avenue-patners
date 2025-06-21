import logger from "@/lib/logger";
import { db, deleteRedisKeysByPattern } from "@/db/connection";
import { eventTicketsTable, type Transaction, eventsTable } from "@/db/schema";
import { and, eq, sql } from "drizzle-orm";
import { type UpdateEventTicket } from "@/db/schema";
import { EventService } from "./event.service";

export namespace EventTicketService {
  /**
   * Get a ticket by id
   * @param id
   * @param options additional options for query
   */
  export async function getById(
    id: string,
    options?: {
      /**
       * If event id is provided, a query will check if the ticket
       * belongs to the given event
       */
      eventId?: string;
    },
  ) {
    try {
      const [ticket] = await db
        .select()
        .from(eventTicketsTable)
        .where(
          and(
            eq(eventTicketsTable.id, id),
            options?.eventId ? eq(eventTicketsTable.eventId, options?.eventId) : undefined,
          ),
        );

      return ticket;
    } catch (err) {
      logger.error("Error getting event ticket", {
        module: "event",
        action: "service:eventTicketService:getById",
        error: err,
      });

      throw err;
    }
  }

  /**
   * Get all tickets by event id
   * @param eventId the event id to get tickets for
   * @param options additional options for a query
   */
  export async function getByEventId(
    eventId: string,
    options: {
      serialize: boolean;
    },
  ) {
    try {
      return await db.query.eventTicketsTable.findMany({
        columns: options.serialize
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
        where: eq(eventTicketsTable.eventId, eventId),
      });
    } catch (err) {
      logger.error("Error getting event ticket", {
        module: "ticket",
        action: "service:eventTicketService:getByEventId",
        error: err,
      });

      throw err;
    }
  }

  /**
   * Update an event ticket in db
   * @param id id of event ticket to update
   * @param payload new event ticket data
   * @param options additional options for query
   * @returns updated event ticket
   */
  export async function updateById(
    id: string,
    payload: UpdateEventTicket,
    options?: {
      /**
       * Transaction instance
       */
      tx?: Transaction;
    },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;

      const updatedTicket = await queryBuilder.transaction(async (tx) => {
        const [ticket] = await tx
          .update(eventTicketsTable)
          .set(payload)
          .where(eq(eventTicketsTable.id, id))
          .returning();

        if (payload.price || payload.quantity) {
          await EventService.updateEventStats(ticket.eventId, { tx });
        }

        const event = await tx.query.eventsTable.findFirst({
          where: eq(eventsTable.id, ticket.eventId),
          columns: {
            slug: true,
          },
        });

        if (event?.slug) {
          await invalidateEventCache(event.slug);
        }

        return ticket;
      });

      logger.audit("Event ticket updated", {
        module: "event",
        action: "service:eventTicketService:updateById",
        ticket: updatedTicket,
      });

      return updatedTicket;
    } catch (err) {
      logger.error("Error updating event ticket", {
        module: "event",
        action: "service:eventTicketService:updateById",
      });

      throw err;
    }
  }

  /**
   * Invalidate Redis cache for an event
   * @param eventSlug the slug of the event to invalidate cache for
   */
  export async function invalidateEventCache(eventSlug: string) {
    if (!eventSlug) return;

    try {
      await deleteRedisKeysByPattern(`event:slug=${eventSlug}:*`);
      logger.info("Event cache invalidated", {
        module: "event",
        action: "service:eventTicketService:invalidateEventCache",
        eventSlug,
      });
    } catch (err) {
      logger.error("Error invalidating event cache", {
        module: "event",
        action: "service:eventTicketService:invalidateEventCache",
        error: err,
      });
      // Don't throw the error, just log it to prevent transaction failure
    }
  }

  export async function updateTicketQuantity(
    ticketId: string,
    operationType: "add" | "remove",
    amount: number,
  ) {
    try {
      return await db.transaction(async (tx) => {
        // Fetch the current ticket
        const ticket = await tx.query.eventTicketsTable.findFirst({
          where: eq(eventTicketsTable.id, ticketId),
          with: {
            event: {
              columns: {
                slug: true,
              },
            },
          },
        });

        if (!ticket) {
          throw new Error("Ticket not found");
        }

        // Calculate new quantity
        let newQuantity = ticket.quantity;
        if (operationType === "add") {
          newQuantity += amount;
        } else {
          newQuantity -= amount;
        }

        if (newQuantity < ticket.soldQuantity) {
          logger.error("New quantity can't be less than already sold quantity", {
            module: "event",
            action: "service:eventTicketService:updateTicketQuantity",
            error: "New quantity can't be less than already sold quantity",
          });
          throw new Error("New quantity can't be less than already sold quantity");
        }

        // Update using Drizzle ORM query builder
        const [updatedTicket] = await tx
          .update(eventTicketsTable)
          .set({ quantity: newQuantity })
          .where(eq(eventTicketsTable.id, ticketId))
          .returning();

        await EventService.updateEventStats(ticket.eventId, { tx });

        if (ticket.event?.slug) {
          await EventTicketService.invalidateEventCache(ticket.event.slug);
        }

        return updatedTicket;
      });
    } catch (err) {
      logger.error("Error updating ticket quantity", {
        module: "event",
        action: "service:eventTicketService:updateTicketQuantity",
        error: err,
      });

      throw err;
    }
  }
}
