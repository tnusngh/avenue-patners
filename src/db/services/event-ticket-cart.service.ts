import { db } from "../connection";
import {
  type NewEventTicketCart,
  eventTicketCartTable,
  eventTicketCartItemsTable,
  type NewEventTicketCartItem,
} from "@/db/schema";
import { and, eq, isNull } from "drizzle-orm";
import logger from "@/lib/logger";
import { type DBTransaction } from "@/db/schema";

type CreateCartPayload = NewEventTicketCart & {
  tickets: Omit<NewEventTicketCartItem, "cartId">[];
};

export namespace EventTicketCartService {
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

      const tickets =   await tx.insert(eventTicketCartItemsTable).values(
          payload.tickets.map((ticket) => ({
            cartId: cart.id,
            ticketId: ticket.ticketId,
            quantity: ticket.quantity,
            price: ticket.price,
            name: ticket.name,
            promoCode: ticket.promoCode ?? null,
          })),
        ).returning();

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
}
