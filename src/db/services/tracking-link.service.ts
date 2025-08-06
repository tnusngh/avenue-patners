import { and, eq } from "drizzle-orm";
import logger from "../../lib/logger";
import { db } from "../connection";
import { type NewTrackingLink, trackingLinksTable } from "../schema";

export namespace TrackingLinksService {
  export async function create(payload: NewTrackingLink) {
    try {
      const trackingLink = await db.insert(trackingLinksTable).values(payload).returning();

      logger.audit("Tracking link created", {
        module: "trackingLink",
        action: "create",
        trackingLink,
      });

      return trackingLink;
    } catch (err) {
      logger.error("Error creating tracking link", {
        module: "trackingLink",
        action: "create",
        error: err,
      });
      throw err;
    }
  }

  export async function getByEventIdAndLink(eventId: string, link: string) {
    return db.query.trackingLinksTable.findFirst({
      where: and(eq(trackingLinksTable.eventId, eventId), eq(trackingLinksTable.link, link)),
    });
  }
}
