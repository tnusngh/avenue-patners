import logger from "../../lib/logger";
import { db } from "../connection";
import {
  type DBTransaction,
  eventTicketsTransactionsQrsTable,
  type NewEventTicketsTransactionsQrs,
} from "../schema";
import { eq } from "drizzle-orm";

export namespace EventTicketTransactionsQrsService {
  export async function create(
    payload: NewEventTicketsTransactionsQrs[],
    options?: { tx?: DBTransaction },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;

      const qrs = await queryBuilder
        .insert(eventTicketsTransactionsQrsTable)
        .values(Array.isArray(payload) ? payload : [payload])
        .returning();

      logger.audit("Event ticket transactions qrs created", {
        module: "transactionTicketQrs",
        action: "service:eventTicketTransactionsQrs:create",
        qrs,
      });

      return qrs;
    } catch (err) {
      logger.error("Error creating event ticket transactions qrs", {
        module: "transactionTicketQrs",
        action: "service:eventTicketTransactionsQrs:create",
        error: err,
        payload,
      });

      throw err;
    }
  }

  export async function getByTransactionId(transactionId: string) {
    try {
      const qrs = await db.query.eventTicketsTransactionsQrsTable.findMany({
        where: eq(eventTicketsTransactionsQrsTable.transactionId, transactionId),
      });

      return qrs;
    } catch (err) {
      logger.error("Error getting event ticket transactions qrs by transaction id", {
        module: "transactionTicketQrs",
        action: "service:eventTicketTransactionsQrs:getByTransactionId",
        error: err,
        transactionId,
      });

      throw err;
    }
  }
}
