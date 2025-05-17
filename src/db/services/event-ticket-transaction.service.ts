import logger from "@/lib/logger";
import {
  eventTicketTransactionTable,
  type NewEventTicketTransaction,
} from "../schema/event/event_tickets_transactions.db";
import { db } from "../connection";
import { eq } from "drizzle-orm";
import { eventsTable, organizersTable } from "../schema";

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
          refundedAt: payload.refundedAt,
          organizerShare: payload.organizerShare,
          status: payload.status,
          stripeChargeId: payload.stripeChargeId,
          cartId: payload.cartId,
          transactionAmount: payload.transactionAmount,
          stripeFee: payload.stripeFee,
          netTransactionAmount: payload.netTransactionAmount,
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

  export async function getByCustomerId(customerId: string) {
    try {
      const eventTicketTransaction = await db
        .select({
          id: eventTicketTransactionTable.id,
          saleReference: eventTicketTransactionTable.saleReference,
          transactionAmount: eventTicketTransactionTable.transactionAmount,
          currency: eventTicketTransactionTable.currency,
          status: eventTicketTransactionTable.status,
          receiptUrl: eventTicketTransactionTable.receiptUrl,
          event: {
            slug: eventsTable.eventSlug,
            name: eventsTable.eventName,
            description: eventsTable.eventDescription,
          },
          organizer: {
            name: organizersTable.organizerName,
          },
        })
        .from(eventTicketTransactionTable)
        .where(eq(eventTicketTransactionTable.customerId, customerId))
        .leftJoin(eventsTable, eq(eventsTable.id, eventTicketTransactionTable.eventId))
        .leftJoin(organizersTable, eq(organizersTable.id, eventTicketTransactionTable.organizerId));

      return eventTicketTransaction ?? null;
    } catch (err) {
      logger.error("Error getting event ticket transaction", {
        module: "ticket",
        action: "service:eventTicketTransaction:getByCustomerId",
      });

      throw err;
    }
  }
}
