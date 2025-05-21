import logger from "@/lib/logger";
import {
  eventTicketTransactionTable,
  type NewEventTicketTransaction,
} from "../schema/event/event_tickets_transactions.db";
import { db } from "../connection";
import { eq, sql } from "drizzle-orm";
import { eventCategoryTable, eventsTable, eventTicketsTable } from "../schema";
import { eventTicketCartItemsTable } from "../schema/event/event_ticket_cart.db";

type Ticket = {
  id: string | null;
  name: string | null;
  description: string | null;
  price: number | null;
  quantity: number | null;
};

type TransactionWithTickets = {
  id: string;
  saleReference: string;
  transactionAmount: number;
  currency: string;
  status: string;
  receiptUrl: string | null;
  cartId: string;
  event: {
    name: string | null;
    slug: string | null;
    type: string | null;
    timezone: string | null;
    startDate: Date | null;
    endDate: Date | null;
    venueName: string | null;
    flyer: string | null;
    createdAt: Date | null;
    category: string | null;
  } | null;
  tickets: Ticket[];
};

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
      // Get transactions with all related data in a single query
      const transactions = await db
        .select({
          id: eventTicketTransactionTable.id,
          saleReference: eventTicketTransactionTable.saleReference,
          transactionAmount: eventTicketTransactionTable.transactionAmount,
          currency: eventTicketTransactionTable.currency,
          status: eventTicketTransactionTable.status,
          receiptUrl: eventTicketTransactionTable.receiptUrl,
          cartId: eventTicketTransactionTable.cartId,
          createdAt: eventTicketTransactionTable.createdAt,
          event: {
            name: eventsTable.eventName,
            slug: eventsTable.eventSlug,
            type: eventsTable.eventType,
            timezone: eventsTable.timezone,
            startDate: eventsTable.startDate,
            endDate: eventsTable.endDate,
            venueName: eventsTable.venueName,
            flyer: eventsTable.eventFlyer,
            createdAt: eventsTable.createdAt,
            category: eventCategoryTable.title,
          },
          tickets: {
            id: eventTicketsTable.id,
            name: eventTicketsTable.name,
            description: eventTicketsTable.description,
            price: eventTicketsTable.price,
            quantity: eventTicketCartItemsTable.quantity,
          },
        })
        .from(eventTicketTransactionTable)
        .where(eq(eventTicketTransactionTable.customerId, customerId))
        .leftJoin(eventsTable, eq(eventsTable.id, eventTicketTransactionTable.eventId))
        .leftJoin(eventCategoryTable, eq(eventsTable.categoryId, eventCategoryTable.id))
        .leftJoin(
          eventTicketCartItemsTable,
          eq(eventTicketCartItemsTable.cartId, eventTicketTransactionTable.cartId),
        )
        .leftJoin(eventTicketsTable, eq(eventTicketsTable.id, eventTicketCartItemsTable.ticketId))
        .orderBy(sql`${eventTicketTransactionTable.createdAt} desc`);

      // Group tickets by transaction using array
      const groupedTransactions = transactions.reduce(
        (acc: TransactionWithTickets[], transaction) => {
          const existingTransaction = acc.find((t) => t.id === transaction.id);

          if (existingTransaction) {
            if (transaction.tickets.id) {
              existingTransaction.tickets.push(transaction.tickets);
            }
          } else {
            acc.push({
              ...transaction,
              tickets: transaction.tickets.id ? [transaction.tickets] : [],
            });
          }
          return acc;
        },
        [],
      );

      return groupedTransactions;
    } catch (err) {
      logger.error("Error getting event ticket transaction", {
        module: "ticket",
        action: "service:eventTicketTransaction:getByCustomerId",
        error: err,
      });

      throw err;
    }
  }
}
