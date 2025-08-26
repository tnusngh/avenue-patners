import { db } from "../connection";
import {
  type NewEventTicketCart,
  eventTicketCartTable,
  eventTicketCartItemsTable,
  type NewEventTicketCartItem,
  CartStatus,
} from "@/db/schema";
import { and, eq, isNull } from "drizzle-orm";
import logger from "@/lib/logger";
import { type DBTransaction } from "@/db/schema";
import { EventTicketTransactionService } from "./event-ticket-transaction.service";

type CreateCartPayload = NewEventTicketCart & {
  tickets: Omit<NewEventTicketCartItem, "cartId">[];
};

export namespace EventTicketCartService {
  /**
   * @description Updates a cart by ID
   * @param id The cart ID
   * @param data The fields to update
   * @param options Extra options to configure query
   * @returns The updated cart
   */
  export async function update(
    id: string,
    data: Partial<NewEventTicketCart>,
    options?: { tx?: DBTransaction },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;
      const [updatedCart] = await queryBuilder
        .update(eventTicketCartTable)
        .set({ ...data, updatedAt: new Date() })
        .where(eq(eventTicketCartTable.id, id))
        .returning();
      return updatedCart;
    } catch (error) {
      logger.error("Error updating cart:", {
        module: "cart",
        action: "service:update",
        error: error,
        cartId: id,
      });
      throw error;
    }
  }
  /**
   * @description Creates a new cart
   * @param payload The cart to create
   * @param options Extra options to configure query
   * @returns The created cart
   */
  export async function create(payload: CreateCartPayload, options?: { tx?: DBTransaction }) {
    try {
      const queryBuilder = options?.tx ?? db;

      const createdCart = await queryBuilder.transaction(async (tx) => {
        const [cart] = await tx
          .insert(eventTicketCartTable)
          .values({
            currency: payload.currency,
            customerId: payload.customerId,
            eventId: payload.eventId,
            organizerId: payload.organizerId,
            totalAmount: payload.totalAmount,
          })
          .returning();

        const tickets = await tx
          .insert(eventTicketCartItemsTable)
          .values(
            payload.tickets.map((ticket) => ({
              cartId: cart.id,
              ticketId: ticket.ticketId,
              quantity: ticket.quantity,
              price: ticket.price,
              name: ticket.name,
            })),
          )
          .returning();

        return { ...cart, tickets };
      });

      logger.audit(`Cart created: ${createdCart.id}`, {
        module: "cart",
        action: "service:create",
        customerId: createdCart.customerId,
        eventId: createdCart.eventId,
      });

      return createdCart;
    } catch (error) {
      logger.error("Error creating cart:", {
        module: "cart",
        action: "service:create",
        error: error,
      });
      throw error;
    }
  }

  /**
   * @description Gets a cart by ID
   * @param id The cart ID
   * @returns The cart with its items
   */
  export async function getById(id: string) {
    try {
      const [cart] = await db
        .select()
        .from(eventTicketCartTable)
        .where(and(eq(eventTicketCartTable.id, id), isNull(eventTicketCartTable.deletedAt)));

      if (!cart) {
        return null;
      }

      const tickets = await db
        .select()
        .from(eventTicketCartItemsTable)
        .where(eq(eventTicketCartItemsTable.cartId, id));

      return {
        ...cart,
        tickets,
      };
    } catch (error) {
      logger.error("Error getting cart by ID:", {
        module: "cart",
        action: "service:getById",
        error: error,
        cartId: id,
      });
      throw error;
    }
  }

  /**
   * @description Gets a cart by customer ID and event ID
   * @param customerId The customer ID
   * @param eventId The event ID
   * @returns The cart with its items
   */
  export async function getByCustomerAndEvent(customerId: string, eventId: string) {
    try {
      const [cart] = await db
        .select()
        .from(eventTicketCartTable)
        .where(
          and(
            eq(eventTicketCartTable.customerId, customerId),
            eq(eventTicketCartTable.eventId, eventId),
            isNull(eventTicketCartTable.deletedAt),
          ),
        );

      if (!cart) {
        return null;
      }

      const tickets = await db
        .select()
        .from(eventTicketCartItemsTable)
        .where(eq(eventTicketCartItemsTable.cartId, cart.id));

      return {
        ...cart,
        tickets,
      };
    } catch (error) {
      logger.error("Error getting cart by customer and event:", {
        module: "cart",
        action: "service:getByCustomerAndEvent",
        error: error,
        customerId,
        eventId,
      });
      throw error;
    }
  }

  /**
   * @description Gets abandoned carts for an event (PENDING status) but excludes customers
   * who have completed transactions for the same event. This ensures we only target
   * customers who truly abandoned their cart and never returned to buy tickets.
   * @param eventId The event ID
   * @param options Extra options to configure query
   * @returns Array of abandoned carts with customer information, excluding buyers
   */
  export async function getAbandonedCartsByEventId(
    eventId: string,
    options?: {
      tx?: DBTransaction;
    },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;

      // First, get all abandoned carts for the event
      const abandonedCarts = await queryBuilder.query.eventTicketCartTable.findMany({
        where: and(
          eq(eventTicketCartTable.eventId, eventId),
          eq(eventTicketCartTable.status, CartStatus.PENDING),
          isNull(eventTicketCartTable.deletedAt),
        ),
        with: {
          customer: {
            columns: {
              id: true,
              email: true,
              phoneNumber: true,
              firstName: true,
              lastName: true,
            },
          },
        },
      });

      // Get all customers who have completed transactions for this event
      const { transactions } = await EventTicketTransactionService.getByEventId(eventId, {
        transactionStatusFilter: "completed_only",
        withUsers: false,
      });

      // Create a set of customer IDs who have bought tickets
      const buyerCustomerIds = new Set(transactions.map((tx) => tx.customerId).filter(Boolean));

      // Filter out abandoned carts from customers who have bought tickets
      const filteredAbandonedCarts = abandonedCarts.filter(
        (cart) => !buyerCustomerIds.has(cart.customerId),
      );

      return filteredAbandonedCarts;
    } catch (error) {
      logger.error("Error getting abandoned carts by event ID:", {
        module: "cart",
        action: "service:getAbandonedCartsByEventId",
        error: error,
        eventId,
      });
      throw error;
    }
  }
}
