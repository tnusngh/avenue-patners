import logger from "@/lib/logger";
import {
  eventTicketTransactionTable,
  type NewEventTicketTransaction,
} from "../schema/event/event_tickets_transactions.db";
import { db } from "../connection";
import { eq } from "drizzle-orm";

export namespace EventTicketTransactionService {
  /**
   * Creates a new event ticket transaction in db
   * @param payload data to create event ticket transaction
   * @returns created event ticket transaction
   */
  export async function create(payload: NewEventTicketTransaction) {
    try {
      const [eventTicketTransaction] = await db
        .insert(eventTicketTransactionTable)
        .values({
          saleReference: payload.saleReference,
          currency: payload.currency,
          customerId: payload.customerId,
          eventId: payload.eventId,
          intentId: payload.intentId,
          organizerId: payload.organizerId,
          platformFee: payload.platformFee,
          receiptUrl: payload.receiptUrl,
          refundAmount: payload.refundAmount,
          refundReason: payload.refundReason,
          refundDate: payload.refundDate,
          organizerShare: payload.organizerShare,
          status: payload.status,
          stripeChargeId: payload.stripeChargeId,
          ticketId: payload.ticketId,
          ticketQuantity: payload.ticketQuantity,
          totalAmount: payload.totalAmount,
          stripeFee: payload.stripeFee,
          netTransactionAmount: payload.netTransactionAmount,
          ticketPrice: payload.ticketPrice,
        })
        .returning();

      logger.audit("Event ticket transaction created", {
        module: "ticket",
        action: "service:eventTicketTransaction:create",
        eventTicketTransaction,
      });

      return eventTicketTransaction;
    } catch (err) {
      logger.error("Error creating event ticket transaction", {
        module: "ticket",
        action: "service:eventTicketTransaction:create",
      });

      throw err;
    }
  }

  /**
   * Get an event ticket transaction by id
   * @param id id of event ticket transaction to get
   * @returns event ticket transaction
   */
  export async function getByIntentId(intentId: string) {
    try {
      const [eventTicketTransaction] = await db
        .select()
        .from(eventTicketTransactionTable)
        .where(eq(eventTicketTransactionTable.intentId, intentId))
        .limit(1);

      return eventTicketTransaction ?? null;
    } catch (err) {
      logger.error("Error getting event ticket transaction", {
        module: "ticket",
        action: "service:eventTicketTransaction:getByIntentId",
      });

      throw err;
    }
  }
}
