import logger from "@/lib/logger";
import {
  eventTicketTransactionTable,
  type NewEventTicketTransaction,
  type UpdateEventTicketTransaction,
} from "@/db/schema";
import { db } from "../connection";
import { and, count, eq } from "drizzle-orm";
import { type DBTransaction } from "@/db/schema";

export namespace EventTicketTransactionService {
  /**
   * Creates a new event ticket transaction in db
   * @param payload data to create event ticket transaction
   * @param options extra config for the query
   * @returns created event ticket transaction
   */
  export async function create(
    payload: NewEventTicketTransaction,
    options?: {
      /**
       * Transaction instance
       */
      tx?: DBTransaction;
    },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;

      const [eventTicketTransaction] = await queryBuilder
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
          customerFirstName: payload.customerFirstName,
          customerLastName: payload.customerLastName,
          customerEmail: payload.customerEmail,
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
      const transactions = await db.query.eventTicketTransactionTable.findMany({
        columns: {
          id: true,
          saleReference: true,
          transactionAmount: true,
          currency: true,
          status: true,
          receiptUrl: true,
          cartId: true,
          createdAt: true,
          customerFirstName: true,
          customerLastName: true,
          customerEmail: true,
        },
        with: {
          event: {
            columns: {
              name: true,
              slug: true,
              type: true,
              timezone: true,
              startDate: true,
              endDate: true,
              venueName: true,
              flyer: true,
              createdAt: true,
            },
          },
          cart: {
            with: {
              items: {
                columns: {
                  quantity: true,
                  price: true,
                  name: true,
                  description: true,
                  ticketId: true,
                },
              },
            },
          },
        },
        where: eq(eventTicketTransactionTable.customerId, customerId),
        orderBy: (transactions, { desc }) => [desc(transactions.createdAt)],
      });

      // Transform the data to match the expected output structure
      const groupedTransactions = transactions.map((transaction) => ({
        id: transaction.id,
        saleReference: transaction.saleReference,
        transactionAmount: transaction.transactionAmount,
        currency: transaction.currency,
        status: transaction.status,
        receiptUrl: transaction.receiptUrl,
        cartId: transaction.cartId,
        event: transaction.event,
        customer: {
          firstName: transaction.customerFirstName,
          lastName: transaction.customerLastName,
          email: transaction.customerEmail,
        },
        tickets:
          transaction.cart?.items.map((item) => ({
            id: item.ticketId,
            name: item.name,
            description: item.description,
            price: item.price,
            quantity: item.quantity,
          })) ?? [],
      }));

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

      const [{ count: totalItems }] = await db
        .select({ count: count() })
        .from(eventTicketTransactionTable)
        .where(eq(eventTicketTransactionTable.organizerId, organizerId));

      const transactions = await db.query.eventTicketTransactionTable.findMany({
        columns: {
          id: true,
          saleReference: true,
          transactionNumber: true,
          transactionAmount: true,
          currency: true,
          status: true,
          receiptUrl: true,
          cartId: true,
          createdAt: true,
          customerFirstName: true,
          customerLastName: true,
          customerEmail: true,
          checkinStatus: true,
          checkinQuantity: true,
        },
        with: {
          event: {
            columns: {
              name: true,
              slug: true,
              type: true,
              flyer: true,
            },
          },
          cart: {
            with: {
              items: {
                columns: {
                  price: true,
                  name: true,
                  quantity: true,
                  description: true,
                  ticketId: true,
                },
              },
            },
          },
        },
        where: eq(eventTicketTransactionTable.organizerId, organizerId),
        offset,
        limit: options.limit,
        orderBy: (transactions, { desc }) => [desc(transactions.createdAt)],
      });

      const groupedTransactions = transactions.map((transaction) => ({
        id: transaction.id,
        saleReference: transaction.saleReference,
        transactionAmount: transaction.transactionAmount,
        transactionNumber: transaction.transactionNumber,
        currency: transaction.currency,
        status: transaction.status,
        receiptUrl: transaction.receiptUrl,
        cartId: transaction.cartId,
        event: transaction.event,
        checkinStatus: transaction.checkinStatus,
        checkinQuantity: transaction.checkinQuantity,
        createdAt: transaction.createdAt,
        tickets:
          transaction.cart?.items.map((item) => ({
            id: item.ticketId,
            name: item.name,
            description: item.description,
            price: item.price,
            quantity: item.quantity,
          })) ?? [],
        customer: {
          firstName: transaction.customerFirstName,
          lastName: transaction.customerLastName,
          email: transaction.customerEmail,
        },
      }));

      return {
        transactions: groupedTransactions,
        pagination: {
          page: options.page,
          limit: options.limit,
          totalPages: Math.ceil(totalItems / options.limit),
          totalItems,
        },
      };
    } catch (err) {
      logger.error("Error getting event ticket transaction", {
        module: "ticket",
        action: "service:eventTicketTransaction:getByOrganizerId",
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

      const [{ count: totalItems }] = await db
        .select({ count: count() })
        .from(eventTicketTransactionTable)
        .where(eq(eventTicketTransactionTable.eventId, eventId));

      const transactions = await db.query.eventTicketTransactionTable.findMany({
        columns: {
          id: true,
          saleReference: true,
          transactionAmount: true,
          transactionNumber: true,
          currency: true,
          status: true,
          createdAt: true,
          customerFirstName: true,
          customerLastName: true,
          customerEmail: true,
          checkinStatus: true,
          checkinQuantity: true,
        },
        with: {
          cart: {
            with: {
              items: {
                columns: {
                  quantity: true,
                  name: true,
                  price: true,
                  ticketId: true,
                  description: true,
                },
              },
            },
          },
        },
        where: eq(eventTicketTransactionTable.eventId, eventId),
        offset,
        limit: options.limit,
        orderBy: (transactions, { desc }) => [desc(transactions.createdAt)],
      });

      const groupedTransactions = transactions.map((transaction) => ({
        id: transaction.id,
        saleReference: transaction.saleReference,
        transactionAmount: transaction.transactionAmount,
        transactionNumber: transaction.transactionNumber,
        currency: transaction.currency,
        status: transaction.status,
        checkinStatus: transaction.checkinStatus,
        checkinQuantity: transaction.checkinQuantity,
        createdAt: transaction.createdAt,
        tickets:
          transaction.cart?.items.map((item) => ({
            id: item.ticketId,
            name: item.name,
            description: item.description,
            price: item.price,
            quantity: item.quantity,
          })) ?? [],
        customer: {
          firstName: transaction.customerFirstName,
          lastName: transaction.customerLastName,
          email: transaction.customerEmail,
        },
      }));

      return {
        transactions: groupedTransactions,
        pagination: {
          page: options.page,
          limit: options.limit,
          totalPages: Math.ceil(totalItems / options.limit),
          totalItems,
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

  /**
   * Get event ticket transactions by organizer ID and customer ID
   * @param organizerId ID of the organizer
   * @param customerId ID of the customer
   * @returns List of event ticket transactions
   */
  export async function getByOrganizerAndCustomerId(organizerId: string, customerId: string) {
    try {
      const transactions = await db.query.eventTicketTransactionTable.findMany({
        columns: {
          id: true,
          saleReference: true,
          transactionAmount: true,
          transactionNumber: true,
          currency: true,
          status: true,
          receiptUrl: true,
          cartId: true,
          createdAt: true,
        },
        with: {
          event: {
            columns: {
              name: true,
              slug: true,
              type: true,
              timezone: true,
              startDate: true,
              endDate: true,
              venueName: true,
              flyer: true,
            },
          },
          cart: {
            with: {
              items: {
                columns: {
                  quantity: true,
                  name: true,
                  price: true,
                  description: true,
                  ticketId: true,
                },
              },
            },
          },
        },
        where: and(
          eq(eventTicketTransactionTable.organizerId, organizerId),
          eq(eventTicketTransactionTable.customerId, customerId),
        ),
        orderBy: (transactions, { desc }) => [desc(transactions.createdAt)],
      });

      // Transform the data to match the expected output structure
      const groupedTransactions = transactions.map((transaction) => ({
        id: transaction.id,
        saleReference: transaction.saleReference,
        transactionAmount: transaction.transactionAmount,
        transactionNumber: transaction.transactionNumber,
        currency: transaction.currency,
        status: transaction.status,
        receiptUrl: transaction.receiptUrl,
        cartId: transaction.cartId,
        event: transaction.event,
        tickets:
          transaction.cart?.items.map((item) => ({
            id: item.ticketId,
            name: item.name,
            description: item.description,
            price: item.price,
            quantity: item.quantity,
          })) ?? [],
      }));

      return groupedTransactions;
    } catch (err) {
      logger.error("Error getting event ticket transactions", {
        module: "ticket",
        action: "service:eventTicketTransaction:getByOrganizerIdAndCustomerId",
        error: err,
        organizerId,
        customerId,
      });

      throw err;
    }
  }

  /**
   * Get transaction by id
   * @param id of the transaction
   * @param options extra options to configure the query
   */
  export async function getById(id: string) {
    try {
      const transaction = await db.query.eventTicketTransactionTable.findFirst({
        where: eq(eventTicketTransactionTable.id, id),
        with: {
          cart: {
            with: {
              items: true,
            },
          },
        },
      });

      return transaction ?? null;
    } catch (err) {
      logger.error("Error getting event ticket transaction", {
        module: "ticket",
        action: "service:eventTicketTransaction:getById",
        error: err,
      });

      throw err;
    }
  }

  /**
   * Updates the event ticket transaction with the given transaction ID using the provided payload.
   *
   * @param transactionId The unique identifier of the transaction to be updated.
   * @param payload things to update
   * @param options extra options to configure the query
   */
  export async function update(
    transactionId: string,
    payload: UpdateEventTicketTransaction,
    options?: {
      /**
       * Transaction instance
       */
      tx?: DBTransaction;
    },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;

      const [updatedTransaction] = await queryBuilder
        .update(eventTicketTransactionTable)
        .set(payload)
        .where(eq(eventTicketTransactionTable.id, transactionId))
        .returning();

      logger.audit("Event ticket transaction updated", {
        module: "ticket",
        action: "service:eventTicketTransaction:update",
        updatedTransaction,
      });

      return updatedTransaction;
    } catch (err) {
      logger.error("Error updating event ticket transaction", {
        module: "ticket",
        action: "service:eventTicketTransaction:update",
        error: err,
      });

      throw err;
    }
  }
}
