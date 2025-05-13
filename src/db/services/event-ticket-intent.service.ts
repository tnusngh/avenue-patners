import logger from "@/lib/logger";
import { db } from "../connection";
import {
  eventTicketIntentTable,
  type UpdateEventTicketIntent,
  type NewEventTicketIntent,
} from "../schema/payments/event_ticket_intent.db";
import { and, eq } from "drizzle-orm";

export namespace EventTicketIntentService {
  /**
   * Create a new event ticket intent in db
   * @param payload data to create event ticket intent
   * @returns created event ticket intent
   */
  export async function create(payload: NewEventTicketIntent) {
    try {
      const [eventTicketIntent] = await db
        .insert(eventTicketIntentTable)
        .values({
          customerId: payload.customerId,
          eventId: payload.eventId,
          ticketId: payload.ticketId,
          organizerId: payload.organizerId,
          stripeIntentId: payload.stripeIntentId,
          ticketQuantity: payload.ticketQuantity,
          totalAmount: payload.totalAmount,
          currency: payload.currency,
          stripeCustomerId: payload.stripeCustomerId,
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
   * Update an event ticket intent in db
   * @param id id of event ticket intent to get
   * @param payload New event ticket intent data
   */
  export async function update(id: string, payload: UpdateEventTicketIntent) {
    try {
      const [eventTicketIntent] = await db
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
    ticketId: string;
    organizerId: string;
    ticketQuantity: number;
    totalAmount: number;
    currency: string;
  }) {
    try {
      const whereConditions = and(
        eq(eventTicketIntentTable.customerId, conditions.customerId),
        eq(eventTicketIntentTable.eventId, conditions.eventId),
        eq(eventTicketIntentTable.ticketId, conditions.ticketId),
        eq(eventTicketIntentTable.organizerId, conditions.organizerId),
        eq(eventTicketIntentTable.ticketQuantity, conditions.ticketQuantity),
        eq(eventTicketIntentTable.totalAmount, conditions.totalAmount),
        eq(eventTicketIntentTable.currency, conditions.currency),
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
}
