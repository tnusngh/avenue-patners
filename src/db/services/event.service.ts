import logger from "@/lib/logger";
import { db } from "../connection";
import { eventsTable, type NewEvent } from "../schema/events.db";

export async function createEventService(event: NewEvent) {
  try {
    const createdEvent = await db.insert(eventsTable).values(event).returning();

    logger.info(`Event created: ${createdEvent[0].id}`);

    return createdEvent;
  } catch (error) {
    logger.error("Error creating event:", error);
    throw error;
  }
}
