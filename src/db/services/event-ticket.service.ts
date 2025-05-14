import logger from "@/lib/logger";
import { db, redis } from "@/db/connection";
import { eventTicketsTable } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { type UpdateEventTicket } from "../schema/event/event_tickets.db";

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
       * Pass event slug to invalidate cache for the event
       */
      eventSlug?: string;
    },
  ) {
    try {
      const [ticket] = await db
        .update(eventTicketsTable)
        .set(payload)
        .where(eq(eventTicketsTable.id, id))
        .returning();

      if (options?.eventSlug) {
        try {
          const cacheKeys = await redis.keys(`event:slug=${options.eventSlug}:*`);
          if (cacheKeys.length > 0) {
            await redis.del(cacheKeys);
          }
        } catch (err) {
          logger.error("Error invalidating event cache", {
            module: "event",
            action: "service:eventTicketService:updateById",
            error: err,
          });
          throw err;
        }
      }

      logger.audit("Event ticket updated", {
        module: "event",
        action: "service:eventTicketService:updateById",
        ticket,
      });

      return ticket;
    } catch (err) {
      logger.error("Error updating event ticket", {
        module: "event",
        action: "service:eventTicketService:updateById",
      });

      throw err;
    }
  }
}
