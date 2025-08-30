import { eq } from "drizzle-orm";
import logger from "../../lib/logger";
import { db } from "../connection";
import { eventAttachmentsTable } from "../schema";

export namespace EventAttachmentService {
  export async function deleteById(id: string) {
    try {
      const [deleted] = await db
        .update(eventAttachmentsTable)
        .set({ deletedAt: new Date() })
        .where(eq(eventAttachmentsTable.id, id))
        .returning();

      logger.audit("Deleted event attachment", {
        module: "event",
        action: "service:eventAttachment:deleteById",
        id,
      });

      return deleted;
    } catch (err) {
      logger.error("Error deleting event attachment", {
        module: "event",
        action: "service:eventAttachment:deleteById",
        error: err,
        id,
      });

      throw err;
    }
  }
}
