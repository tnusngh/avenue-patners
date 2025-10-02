import { db } from "@/db/connection";
import {
  eventCheckinsTable,
  type NewEventCheckin,
  type UpdateEventCheckin,
  type DBTransaction,
} from "@/db/schema";
import logger from "@/lib/logger";
import { eq } from "drizzle-orm";

export namespace EventCheckinService {
  /**
   * Create a new checkin for events
   * @param payload data to save in DB
   * @param options extra options to configure the query
   */
  export async function create(
    payload: NewEventCheckin,
    options?: {
      /**
       * DB transaction instance
       */
      tx?: DBTransaction;
    },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;

      const [createdCheckin] = await queryBuilder
        .insert(eventCheckinsTable)
        .values({
          eventId: payload.eventId,
          transactionId: payload.transactionId,
          customerId: payload.customerId,
          checkedInBy: payload.checkedInBy,
          checkinQuantity: payload.checkinQuantity,
          qrId: payload.qrId,
        })
        .returning();

      logger.audit("Event checkin created", {
        module: "organizer",
        action: "service:eventCheckinService:create",
        createdCheckin,
      });

      return createdCheckin;
    } catch (err) {
      logger.error("Error creating event checkin", {
        module: "organizer",
        action: "service:eventCheckinService:create",
        error: err,
        payload,
      });

      throw err;
    }
  }

  /**
   * Updates an event checkin in the database.
   *
   * @param id - The unique identifier of the checkin to update.
   * @param payload - The data to update.
   * @param options - Additional options for the update process.
   */
  export async function update(
    id: string,
    payload: UpdateEventCheckin,
    options?: {
      /**
       * DB transaction instance
       */
      tx?: DBTransaction;
    },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;

      const [updatedCheckin] = await queryBuilder
        .update(eventCheckinsTable)
        .set({
          ...payload,
          updatedAt: new Date(),
        })
        .where(eq(eventCheckinsTable.id, id))
        .returning();

      logger.audit("Event checkin updated", {
        module: "organizer",
        action: "service:eventCheckinService:update",
        updatedCheckin,
      });

      return updatedCheckin;
    } catch (err) {
      logger.error("Error updating event checkin", {
        module: "organizer",
        action: "service:eventCheckinService:update",
        error: err,
        id,
      });

      throw err;
    }
  }

  /**
   * Get checkins by transaction id
   *
   * @param transactionId The unique identifier of the transaction.
   * @param options extra options to configure the query
   */
  export async function getByTransactionId(
    transactionId: string,
    options?: {
      withItems?: boolean;
      /**
       * DB transaction instance
       */
      tx?: DBTransaction;
    },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;

      return await queryBuilder.query.eventCheckinsTable.findMany({
        where: eq(eventCheckinsTable.transactionId, transactionId),
        with: {
          items: !!options?.withItems || undefined,
        },
      });
    } catch (err) {
      logger.error("Error getting event checkin", {
        module: "organizer",
        action: "service:eventCheckinService:getByTransactionId",
        error: err,
        transactionId,
      });

      throw err;
    }
  }

  export async function getAllByEventId(
    eventId: string,
    options?: {
      withItems?: boolean;
      tx?: DBTransaction;
    },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;

      return await queryBuilder.query.eventCheckinsTable.findMany({
        where: eq(eventCheckinsTable.eventId, eventId),
        with: { items: !!options?.withItems || undefined },
      });
    } catch (err) {
      logger.error("Error getting event checkins", {
        module: "organizer",
        action: "service:eventCheckinService:getAllByEventId",
        error: err,
        eventId,
      });

      throw err;
    }
  }
}
