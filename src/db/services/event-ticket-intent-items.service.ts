import logger from "@/lib/logger";
import { db } from "../connection";
import {
  eventTicketIntentItemsTable,
  type NewEventTicketIntentItem,
} from "../schema/payments/event_ticket_intent_items.db";
import { eq } from "drizzle-orm";

export namespace EventTicketIntentItemsService {
  /**
   * Create multiple event ticket intent items in db
   * @param items array of items to create
   * @returns created event ticket intent items
   */
  export async function createMany(items: NewEventTicketIntentItem[]) {
    try {
      const createdItems = await db.insert(eventTicketIntentItemsTable).values(items).returning();

      logger.audit("Event ticket intent items created", {
        module: "payments",
        action: "service:eventTicketIntentItems:createMany",
        items: createdItems,
      });

      return createdItems;
    } catch (err) {
      logger.error("Error creating event ticket intent items", {
        module: "payments",
        action: "service:eventTicketIntentItems:createMany",
        error: err,
      });

      throw err;
    }
  }

  /**
   * Get all event ticket intent items by intent id
   * @param intentId id of the intent
   * @returns array of event ticket intent items
   */
  export async function getByIntentId(intentId: string) {
    try {
      const items = await db
        .select()
        .from(eventTicketIntentItemsTable)
        .where(eq(eventTicketIntentItemsTable.intentId, intentId));

      return items;
    } catch (err) {
      logger.error("Error getting event ticket intent items", {
        module: "payments",
        action: "service:eventTicketIntentItems:getByIntentId",
        error: err,
      });

      throw err;
    }
  }
}
