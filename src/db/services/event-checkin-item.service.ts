import logger from "@/lib/logger";
import {
  type DBTransaction,
  eventCheckinsItemsTable,
  type NewEventCheckinsItem,
} from "@/db/schema";
import { db } from "@/db/connection";
import { eq } from "drizzle-orm";

export namespace EventCheckinItemService {
  /**
   * Creates one or multiple event checkin items in the database.
   *
   * @param payload - The event checkin item(s) to be created.
   * @param options - Additional options for the creation process.
   */
  export async function create(
    payload: NewEventCheckinsItem | NewEventCheckinsItem[],
    options?: {
      /**
       * DB transaction instance
       */
      tx?: DBTransaction;
    },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;

      const values = Array.isArray(payload) ? payload : [payload];

      const createdCheckinItems = await queryBuilder
        .insert(eventCheckinsItemsTable)
        .values(
          values.map((item) => ({
            ticketId: item.ticketId,
            cartItemId: item.cartItemId,
            checkinId: item.checkinId,
            checkinQuantity: item.checkinQuantity,
          })),
        )
        .returning();

      logger.audit("Event checkin item created", {
        module: "organizer",
        action: "service:eventCheckinItemService:create",
        createdCheckinItems,
      });

      return createdCheckinItems;
    } catch (err) {
      logger.error("Error creating event checkin item", {
        module: "organizer",
        action: "service:eventCheckinItemService:create",
        error: err,
      });

      throw err;
    }
  }

  /**
   * Retrieves event check-in items based on the provided ticket ID.
   *
   * @param ticketId - The unique identifier of the ticket.
   */
  export async function getByTicketId(ticketId: string) {
    try {
      return await db.query.eventCheckinsItemsTable.findMany({
        where: eq(eventCheckinsItemsTable.ticketId, ticketId),
      });
    } catch (err) {
      logger.error("Error getting event checkin item", {
        module: "organizer",
        action: "service:eventCheckinItemService:getByTicketId",
        error: err,
        ticketId,
      });

      throw err;
    }
  }

  /**
   * Get check in items by cart item
   * @param cartItemId unique id of cart item
   */
  export async function getByCartItemId(cartItemId: string) {
    try {
      return await db.query.eventCheckinsItemsTable.findMany({
        where: eq(eventCheckinsItemsTable.cartItemId, cartItemId),
      });
    } catch (err) {
      logger.error("Error getting event checkin item", {
        module: "organizer",
        action: "service:eventCheckinItemService:getByCartItemId",
        error: err,
        cartItemId,
      });

      throw err;
    }
  }
}
