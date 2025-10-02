import logger from "@/lib/logger";
import {
  type DBTransaction,
  eventCheckinsItemsTable,
  type NewEventCheckinsItem,
  type UpdateEventCheckinsItem,
} from "@/db/schema";
import { db } from "@/db/connection";
import { eq, and } from "drizzle-orm";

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
            qrId: item.qrId,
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
   * Updates an event checkin item in the database.
   *
   * @param id - The unique identifier of the checkin item to update.
   * @param payload - The data to update.
   * @param options - Additional options for the update process.
   */
  export async function update(
    id: string,
    payload: UpdateEventCheckinsItem,
    options?: {
      /**
       * DB transaction instance
       */
      tx?: DBTransaction;
    },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;

      const [updatedCheckinItem] = await queryBuilder
        .update(eventCheckinsItemsTable)
        .set({
          ...payload,
          updatedAt: new Date(),
        })
        .where(eq(eventCheckinsItemsTable.id, id))
        .returning();

      logger.audit("Event checkin item updated", {
        module: "organizer",
        action: "service:eventCheckinItemService:update",
        updatedCheckinItem,
      });

      return updatedCheckinItem;
    } catch (err) {
      logger.error("Error updating event checkin item", {
        module: "organizer",
        action: "service:eventCheckinItemService:update",
        error: err,
        id,
      });

      throw err;
    }
  }

  /**
   * Deletes an event checkin item from the database.
   *
   * @param id - The unique identifier of the checkin item to delete.
   * @param options - Additional options for the delete process.
   */
  export async function deleteById(
    id: string,
    options?: {
      /**
       * DB transaction instance
       */
      tx?: DBTransaction;
    },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;

      const [deletedCheckinItem] = await queryBuilder
        .delete(eventCheckinsItemsTable)
        .where(eq(eventCheckinsItemsTable.id, id))
        .returning();

      logger.audit("Event checkin item deleted", {
        module: "organizer",
        action: "service:eventCheckinItemService:deleteById",
        deletedCheckinItem,
      });

      return deletedCheckinItem;
    } catch (err) {
      logger.error("Error deleting event checkin item", {
        module: "organizer",
        action: "service:eventCheckinItemService:deleteById",
        error: err,
        id,
      });

      throw err;
    }
  }

  /**
   * Retrieves event check-in items based on the provided ticket ID.
   *
   * @param ticketId - The unique identifier of the ticket.
   * @param options - Additional options for the query.
   */
  export async function getByTicketId(
    ticketId: string,
    options?: {
      /**
       * DB transaction instance
       */
      tx?: DBTransaction;
    },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;

      return await queryBuilder.query.eventCheckinsItemsTable.findMany({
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
   * @param options - Additional options for the query.
   */
  export async function getByCartItemId(
    cartItemId: string,
    options?: {
      /**
       * DB transaction instance
       */
      tx?: DBTransaction;
    },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;

      return await queryBuilder.query.eventCheckinsItemsTable.findMany({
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

  /**
   * Get checkin items by cart item and ticket ID
   * @param cartItemId unique id of cart item
   * @param ticketId unique id of ticket
   * @param options - Additional options for the query.
   */
  export async function getByCartItemIdAndTicketId(
    cartItemId: string,
    ticketId: string,
    options?: {
      /**
       * DB transaction instance
       */
      tx?: DBTransaction;
    },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;

      return await queryBuilder.query.eventCheckinsItemsTable.findMany({
        where: and(
          eq(eventCheckinsItemsTable.cartItemId, cartItemId),
          eq(eventCheckinsItemsTable.ticketId, ticketId),
        ),
      });
    } catch (err) {
      logger.error("Error getting event checkin item", {
        module: "organizer",
        action: "service:eventCheckinItemService:getByCartItemIdAndTicketId",
        error: err,
        cartItemId,
        ticketId,
      });

      throw err;
    }
  }

  /**
   * Get checkin items by checkin ID
   * @param checkinId unique id of checkin
   * @param options - Additional options for the query.
   */
  export async function getByCheckinId(
    checkinId: string,
    options?: {
      /**
       * DB transaction instance
       */
      tx?: DBTransaction;
    },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;

      return await queryBuilder.query.eventCheckinsItemsTable.findMany({
        where: eq(eventCheckinsItemsTable.checkinId, checkinId),
      });
    } catch (err) {
      logger.error("Error getting event checkin item", {
        module: "organizer",
        action: "service:eventCheckinItemService:getByCheckinId",
        error: err,
        checkinId,
      });

      throw err;
    }
  }
}
