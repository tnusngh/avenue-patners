import logger from "../../lib/logger";
import { db } from "../connection";
import {
  type DBTransaction,
  eventTicketsTransactionsQrsTable,
  type NewEventTicketsTransactionsQrs,
  type UpdateEventTicketsTransactionsQrs,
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

  export async function getByTransactionId(
    transactionId: string,
    options?: { tx?: DBTransaction },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;

      const qrs = await queryBuilder.query.eventTicketsTransactionsQrsTable.findMany({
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

  export async function getById(id: string) {
    const qr = await db.query.eventTicketsTransactionsQrsTable.findFirst({
      where: eq(eventTicketsTransactionsQrsTable.id, id),
      with: {
        ticket: true,
        transaction: true,
      },
    });

    return qr;
  }

  export async function update(
    id: string,
    payload: UpdateEventTicketsTransactionsQrs,
    options?: { tx?: DBTransaction },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;
      const updatedQr = await queryBuilder
        .update(eventTicketsTransactionsQrsTable)
        .set({
          ...payload,
          updatedAt: new Date(),
        })
        .where(eq(eventTicketsTransactionsQrsTable.id, id))
        .returning();
      return updatedQr;
    } catch (err) {
      logger.error("Error updating event ticket transactions qr", {
        module: "transactionTicketQrs",
        action: "service:update",
        error: err,
        id,
      });

      throw err;
    }
  }
}
