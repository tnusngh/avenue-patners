import logger from "@/lib/logger";
import {
  type DBTransaction,
  eventTicketTransactionRefundTable,
  type NewEventTicketTransactionRefund,
} from "../schema";
import { db } from "../connection";
import { eq } from "drizzle-orm";

export namespace EventTicketTransactionRefundService {
  /**
   * Create a new event ticket transaction refund.
   * @param payload The refund data.
   * @param options Optional transaction options.
   * @returns The created refund record.
   */
  export async function create(
    payload: NewEventTicketTransactionRefund,
    options?: {
      tx?: DBTransaction;
    },
  ) {
    const queryBuilder = options?.tx ?? db;

    try {
      const [refund] = await queryBuilder
        .insert(eventTicketTransactionRefundTable)
        .values({
          transactionId: payload.transactionId,
          intentId: payload.intentId,
          stripeRefundId: payload.stripeRefundId,
          status: payload.status,
          reason: payload.reason,
          amount: payload.amount,
        })
        .returning();

      logger.audit("Event ticket transaction refund created", {
        module: "ticket",
        action: "service:eventTicketTransactionRefund:create",
        payload: refund,
      });

      return refund;
    } catch (err) {
      logger.error("Error creating event ticket transaction refund", {
        module: "ticket",
        action: "service:eventTicketTransactionRefund:create",
        error: err,
        payload,
      });
      throw err;
    }
  }

  /**
   * Get all refunds for a specific event ticket transaction.
   * @param transactionId The ID of the transaction to get refunds for.
   * @param options Optional transaction options.
   * @returns A list of refund records for the specified transaction.
   */
  export async function getByTransactionId(
    transactionId: string,
    options?: {
      tx?: DBTransaction;
      serialize?: boolean;
    },
  ) {
    const queryBuilder = options?.tx ?? db;

    return await queryBuilder.query.eventTicketTransactionRefundTable.findMany({
      where: eq(eventTicketTransactionRefundTable.transactionId, transactionId),
      columns: options?.serialize ? { status: true, reason: true, amount: true } : undefined,
    });
  }
}
