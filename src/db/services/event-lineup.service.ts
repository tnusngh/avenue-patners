import { eq } from "drizzle-orm";
import { db } from "../connection";
import { eventsLineUpTable } from "../schema";
import logger from "../../lib/logger";

export namespace EventLineupService {
  /**
   * Delete an event lineup by id
   * @param id id of event lineup to delete
   * @returns deleted event lineup
   */
  export async function deleteById(id: string) {
    try {
      const deletedLineup = await db
        .update(eventsLineUpTable)
        .set({ deletedAt: new Date() })
        .where(eq(eventsLineUpTable.id, id))
        .returning();

      logger.audit("Event lineup deleted", {
        module: "event",
        action: "service:eventLineupService:deleteById",
      });

      return deletedLineup;
    } catch (err) {
      logger.error("Error deleting event lineup", {
        module: "event",
        action: "service:eventLineupService:deleteById",
        error: err,
      });

      throw err;
    }
  }
}
