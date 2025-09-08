import logger from "@/lib/logger";
import { db } from "@/db/connection";
import { eventTicketsTable, type DBTransaction } from "@/db/schema";
import { and, eq, sql, max, inArray } from "drizzle-orm";
import { type UpdateEventTicket } from "@/db/schema";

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
              order: true,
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
      tx?: DBTransaction;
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
   * Delete an event ticket by id
   * @param id id of event ticket to delete
   * @returns deleted event ticket
   */
  export async function deleteById(id: string) {
    try {
      const deletedTicket = await db
        .update(eventTicketsTable)
        .set({
          deletedAt: new Date(),
        })
        .where(eq(eventTicketsTable.id, id))
        .returning();

      return deletedTicket;
    } catch (err) {
      logger.error("Error deleting event ticket", {
        module: "ticket",
        action: "service:eventTicketService:deleteById",
        error: err,
      });

      throw err;
    }
  }

  /**
   * Get the maximum ticket price for given ticket IDs
   * @param ticketIds Array of ticket IDs to check
   * @returns The maximum price among the tickets
   */
  export async function getMaxTicketPrice(ticketIds: string[]): Promise<number> {
    if (ticketIds.length === 0) {
      return 0;
    }

    try {
      const result = await db
        .select({ maxPrice: max(eventTicketsTable.price) })
        .from(eventTicketsTable)
        .where(and(inArray(eventTicketsTable.id, ticketIds), eq(eventTicketsTable.isActive, true)));

      return Number(result[0]?.maxPrice || 0);
    } catch (err) {
      logger.error("Error getting max ticket price", {
        module: "event",
        action: "service:eventTicketService:getMaxTicketPrice",
        ticketIds,
        error: err,
      });

      throw err;
    }
  }
}
