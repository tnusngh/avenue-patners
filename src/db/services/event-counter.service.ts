import logger from "@/lib/logger";
import { db } from "../connection";
import { eventCounterTable, EventCounterType } from "../schema/event/event_counter.db";
import { eventsTable } from "../schema";
import { and, eq } from "drizzle-orm";

export namespace EventCounterService {
  export async function generateSaleReference(eventId: string) {
    try {
      const [event] = await db
        .select({ name: eventsTable.name })
        .from(eventsTable)
        .where(eq(eventsTable.id, eventId));

      if (!event) {
        throw new Error(`Event not found with id: ${eventId}`);
      }

      const initials = event.name
        ? event?.name
            .split(/\s+/)
            .map((word: string) => word.charAt(0).toUpperCase())
            .join("")
            .substring(0, 3)
        : "";

      const ref = await db.transaction(async (tx) => {
        // Try to get existing counter
        const [counter] = await tx
          .select({ value: eventCounterTable.currentValue })
          .from(eventCounterTable)
          .where(
            and(
              eq(eventCounterTable.eventId, eventId),
              eq(eventCounterTable.counterType, EventCounterType.SALE_REFERENCE),
            ),
          );

        let nextValue = 1;

        if (counter) {
          // Increment existing counter
          nextValue = counter.value + 1;
          await tx
            .update(eventCounterTable)
            .set({ currentValue: nextValue })
            .where(
              and(
                eq(eventCounterTable.eventId, eventId),
                eq(eventCounterTable.counterType, EventCounterType.SALE_REFERENCE),
              ),
            );
        } else {
          // Create new counter
          await tx.insert(eventCounterTable).values({
            eventId,
            counterType: EventCounterType.SALE_REFERENCE,
            currentValue: nextValue,
          });
        }

        // Format with padding (e.g., 01, 02... 99, 100)
        const paddedNumber = nextValue.toString().padStart(2, "0");
        return `${initials}_${paddedNumber}`;
      });

      return ref;
    } catch (err) {
      logger.error("Error generating sale reference", {
        module: "event",
        action: "service:eventCounterService:generateSaleReference",
      });

      throw err;
    }
  }
}
