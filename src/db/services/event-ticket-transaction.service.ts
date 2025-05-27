import logger from "@/lib/logger";
import {
  eventTicketTransactionTable,
  type NewEventTicketTransaction,
} from "../schema/event/event_tickets_transactions.db";
import { db } from "../connection";
import { count, eq, sql } from "drizzle-orm";
import { eventsTable, eventTicketsTable, userTable } from "../schema";
import { eventTicketCartItemsTable } from "../schema/event/event_ticket_cart.db";

type Ticket = {
  id: string | null;
  name: string | null;
  description?: string | null;
  price?: number | null;
  quantity: number | null;
};

type TransactionWithTickets = {
  id: string;
  saleReference: string;
  transactionAmount: number;
  currency: string;
  status: string;
  receiptUrl?: string | null;
  cartId?: string;
  customer?: string;
  event?: {
    name?: string | null;
    slug?: string | null;
    type?: string | null;
    timezone?: string | null;
    startDate?: Date | null;
    endDate?: Date | null;
    venueName?: string | null;
    flyer?: string | null;
    createdAt?: Date | null;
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
        .where(eq(eventTicketTransactionTable.intentId, intentId));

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
        .leftJoin(
          eventTicketCartItemsTable,
          eq(eventTicketCartItemsTable.cartId, eventTicketTransactionTable.cartId),
        )
        .leftJoin(eventTicketsTable, eq(eventTicketsTable.id, eventTicketCartItemsTable.ticketId))
        .orderBy(sql`${eventTicketTransactionTable.createdAt} desc`);

      // Group tickets by transaction using Map for efficient lookups
      const transactionMap = new Map<string, TransactionWithTickets>();

      for (const transaction of transactions) {
        const existingTransaction = transactionMap.get(transaction.id);

        if (existingTransaction) {
          if (transaction.tickets.id) {
            existingTransaction.tickets.push(transaction.tickets);
          }
        } else {
          const newTransaction: TransactionWithTickets = {
            id: transaction.id,
            saleReference: transaction.saleReference,
            transactionAmount: transaction.transactionAmount,
            currency: transaction.currency,
            status: transaction.status,
            receiptUrl: null,
            cartId: transaction.cartId,
            event: transaction.event ?? null,
            tickets: transaction.tickets.id ? [transaction.tickets] : [],
          };
          transactionMap.set(transaction.id, newTransaction);
        }
      }

      const groupedTransactions = Array.from(transactionMap.values());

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

  export async function getByOrganizerId(
    organizerId: string,
    options: {
      page: number;
      limit: number;
    },
  ) {
    try {
      const offset = (options.page - 1) * options.limit;

      const whereClause = eq(eventTicketTransactionTable.organizerId, organizerId);

      const [{ count: totalItems }] = await db
        .select({ count: count() })
        .from(eventTicketTransactionTable)
        .where(whereClause);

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
          customer: {
            firstName: userTable.firstName,
            lastName: userTable.lastName,
          },
          event: {
            name: eventsTable.eventName,
            slug: eventsTable.eventSlug,
            type: eventsTable.eventType,
            flyer: eventsTable.eventFlyer,
          },
          tickets: {
            id: eventTicketsTable.id,
            name: eventTicketsTable.name,
            quantity: eventTicketCartItemsTable.quantity,
          },
        })
        .from(eventTicketTransactionTable)
        .where(whereClause)
        .leftJoin(userTable, eq(userTable.id, eventTicketTransactionTable.customerId))
        .leftJoin(eventsTable, eq(eventsTable.id, eventTicketTransactionTable.eventId))
        .leftJoin(
          eventTicketCartItemsTable,
          eq(eventTicketCartItemsTable.cartId, eventTicketTransactionTable.cartId),
        )
        .leftJoin(eventTicketsTable, eq(eventTicketsTable.id, eventTicketCartItemsTable.ticketId))
        .offset(offset)
        .limit(options.limit)
        .orderBy(sql`${eventTicketTransactionTable.createdAt} desc`);

      // Group tickets by transaction using Map for efficient lookups
      const transactionMap = new Map<string, TransactionWithTickets>();

      for (const transaction of transactions) {
        const existingTransaction = transactionMap.get(transaction.id);

        if (existingTransaction) {
          if (transaction.tickets.id) {
            existingTransaction.tickets.push(transaction.tickets);
          }
        } else {
          const newTransaction: TransactionWithTickets = {
            id: transaction.id,
            saleReference: transaction.saleReference,
            transactionAmount: transaction.transactionAmount,
            currency: transaction.currency,
            status: transaction.status,
            receiptUrl: null,
            cartId: transaction.cartId,
            event: transaction.event ?? null,
            tickets: transaction.tickets.id ? [transaction.tickets] : [],
            customer: transaction?.customer?.firstName + " " + transaction?.customer?.lastName,
          };
          transactionMap.set(transaction.id, newTransaction);
        }
      }

      const groupedTransactions = Array.from(transactionMap.values());

      return {
        transactions: groupedTransactions,
        pagination: {
          page: options.page,
          limit: options.limit,
          totalPages: Math.ceil(totalItems / options.limit),
        },
      };
    } catch (err) {
      logger.error("Error getting event ticket transaction", {
        module: "ticket",
        action: "service:eventTicketTransaction:getByCustomerId",
        error: err,
      });

      throw err;
    }
  }

  export async function getByEventId(
    eventId: string,
    options: {
      page: number;
      limit: number;
    },
  ) {
    try {
      const offset = (options.page - 1) * options.limit;

      const whereClause = eq(eventTicketTransactionTable.eventId, eventId);

      const [{ count: totalItems }] = await db
        .select({ count: count() })
        .from(eventTicketTransactionTable)
        .where(whereClause);

      // Get transactions with all related data in a single query
      const transactions = await db
        .select({
          id: eventTicketTransactionTable.id,
          saleReference: eventTicketTransactionTable.saleReference,
          transactionAmount: eventTicketTransactionTable.transactionAmount,
          currency: eventTicketTransactionTable.currency,
          status: eventTicketTransactionTable.status,
          createdAt: eventTicketTransactionTable.createdAt,
          tickets: {
            id: eventTicketsTable.id,
            name: eventTicketsTable.name,
            quantity: eventTicketCartItemsTable.quantity,
          },
          customer: {
            firstName: userTable.firstName,
            lastName: userTable.lastName,
          },
        })
        .from(eventTicketTransactionTable)
        .where(whereClause)
        .leftJoin(userTable, eq(userTable.id, eventTicketTransactionTable.customerId))
        .leftJoin(
          eventTicketCartItemsTable,
          eq(eventTicketCartItemsTable.cartId, eventTicketTransactionTable.cartId),
        )
        .leftJoin(eventTicketsTable, eq(eventTicketsTable.id, eventTicketCartItemsTable.ticketId))
        .offset(offset)
        .limit(options.limit)
        .orderBy(sql`${eventTicketTransactionTable.createdAt} desc`);

      // Group tickets by transaction using Map for efficient lookups
      const transactionMap = new Map<string, TransactionWithTickets>();

      for (const transaction of transactions) {
        const existingTransaction = transactionMap.get(transaction.id);

        if (existingTransaction) {
          if (transaction.tickets.id) {
            existingTransaction.tickets.push(transaction.tickets);
          }
        } else {
          const newTransaction: TransactionWithTickets = {
            id: transaction.id,
            saleReference: transaction.saleReference,
            transactionAmount: transaction.transactionAmount,
            currency: transaction.currency,
            status: transaction.status,
            tickets: transaction.tickets.id ? [transaction.tickets] : [],
            customer: transaction?.customer?.firstName + " " + transaction?.customer?.lastName,
          };
          transactionMap.set(transaction.id, newTransaction);
        }
      }

      const groupedTransactions = Array.from(transactionMap.values());

      return {
        transactions: groupedTransactions,
        pagination: {
          page: options.page,
          limit: options.limit,
          totalPages: Math.ceil(totalItems / options.limit),
        },
      };
    } catch (err) {
      logger.error("Error getting event ticket transaction by eventId", {
        module: "ticket",
        action: "service:eventTicketTransaction:getByEventId",
        error: err,
        eventId,
      });

      throw err;
    }
  }
}
