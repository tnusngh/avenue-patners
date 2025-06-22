import { db } from "@/db/connection";
import { eventCheckinsTable, type NewEventCheckin, type DBTransaction } from "@/db/schema";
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
   * Get checkins by transaction id
   *
   * @param transactionId The unique identifier of the transaction.
   * @param options extra options to configure the query
   */
  export async function getByTransactionId(
    transactionId: string,
    options?: {
      withItems?: boolean;
    },
  ) {
    try {
      return await db.query.eventCheckinsTable.findMany({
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
}
