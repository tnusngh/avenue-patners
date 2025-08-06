import logger from "@/lib/logger";
import { db } from "../connection";
import {
  eventTicketIntentTable,
  type UpdateEventTicketIntent,
  type NewEventTicketIntent,
} from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { type DBTransaction } from "@/db/schema";

export namespace EventTicketIntentService {
  /**
   * Create new event ticket intent in db
   * @param payload data to create event ticket intent
   * @param options extra options to configure for query
   * @returns created event ticket intent
   */
  export async function create(
    payload: NewEventTicketIntent,
    options?: {
      /**
       * Transaction instance
       */
      tx?: DBTransaction;
    },
  ) {
    const queryBuilder = options?.tx ?? db;

    try {
      const [eventTicketIntent] = await queryBuilder
        .insert(eventTicketIntentTable)
        .values({
          customerId: payload.customerId,
          eventId: payload.eventId,
          organizerId: payload.organizerId,
          stripeIntentId: payload.stripeIntentId,
          totalAmount: payload.totalAmount,
          currency: payload.currency,
          stripeCustomerId: payload.stripeCustomerId,
          cartId: payload.cartId,
          customerFirstName: payload.customerFirstName,
          customerLastName: payload.customerLastName,
          customerEmail: payload.customerEmail,
          succeededAt: payload.succeededAt,
          promoCode: payload.promoCode,
          promoId: payload.promoId,
          trackingLinkId: payload.trackingLinkId,
        })
        .returning();

      logger.audit("Event ticket intent created", {
        module: "payments",
        action: "service:eventTicketIntent:create",
        eventTicketIntent,
      });

      return eventTicketIntent;
    } catch (err) {
      logger.error("Error creating event ticket intent", {
        module: "payments",
        action: "service:eventTicketIntent:create",
        error: err,
      });

      throw err;
    }
  }

  /**
   * Update event ticket intent in db
   * @param id id of event ticket intent to get
   * @param payload New event ticket intent data
   * @param options extra options to configure the query
   */
  export async function update(
    id: string,
    payload: UpdateEventTicketIntent,
    options?: {
      /**
       * Transaction instance
       */
      tx: DBTransaction;
    },
  ) {
    try {
      const queryBuilder = options?.tx ?? db;

      const [eventTicketIntent] = await queryBuilder
        .update(eventTicketIntentTable)
        .set(payload)
        .where(eq(eventTicketIntentTable.id, id))
        .returning();

      logger.audit("Event ticket intent updated", {
        module: "payments",
        action: "service:eventTicketIntent:update",
        eventTicketIntent,
      });

      return eventTicketIntent;
    } catch (err) {
      logger.error("Error updating event ticket intent", {
        module: "payments",
        action: "service:eventTicketIntent:update",
        error: err,
      });

      throw err;
    }
  }

  export async function getByConditions(conditions: {
    customerId: string;
    eventId: string;
    organizerId: string;
    totalAmount: number;
    currency: string;
    cartId: string;
  }) {
    try {
      const whereConditions = and(
        eq(eventTicketIntentTable.customerId, conditions.customerId),
        eq(eventTicketIntentTable.eventId, conditions.eventId),
        eq(eventTicketIntentTable.organizerId, conditions.organizerId),
        eq(eventTicketIntentTable.totalAmount, conditions.totalAmount),
        eq(eventTicketIntentTable.currency, conditions.currency),
        eq(eventTicketIntentTable.cartId, conditions.cartId),
      );

      const eventTicketIntents = await db
        .select()
        .from(eventTicketIntentTable)
        .where(whereConditions);

      return [eventTicketIntents];
    } catch (err) {
      logger.error("Error finding event ticket intent", {
        module: "payments",
        action: "service:eventTicketIntent:find",
        error: err,
      });

      throw err;
    }
  }

  export async function getByStripIntentId(stripeIntentId: string) {
    try {
      const [eventTicketIntent] = await db
        .select()
        .from(eventTicketIntentTable)
        .where(eq(eventTicketIntentTable.stripeIntentId, stripeIntentId))
        .limit(1);

      return eventTicketIntent;
    } catch (err) {
      logger.error("Error getting event ticket intent", {
        module: "payments",
        action: "service:eventTicketIntent:getByStripeIntentId",
        error: err,
      });

      throw err;
    }
  }

  export async function getById(id: string) {
    try {
      const [eventTicketIntent] = await db
        .select()
        .from(eventTicketIntentTable)
        .where(eq(eventTicketIntentTable.id, id))
        .limit(1);

      return eventTicketIntent;
    } catch (err) {
      logger.error("Error getting event ticket intent by id", {
        module: "payments",
        action: "service:eventTicketIntent:getById",
        error: err,
      });

      throw err;
    }
  }
}
