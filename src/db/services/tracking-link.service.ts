import { and, eq, sql } from "drizzle-orm";
import logger from "../../lib/logger";
import { db } from "../connection";
import {
  type DBTransaction,
  type NewTrackingLink,
  trackingLinksTable,
  type UpdateTrackingLink,
} from "../schema";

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

  export async function getById(id: string) {
    return db.query.trackingLinksTable.findFirst({
      where: eq(trackingLinksTable.id, id),
    });
  }

  export async function getAllByOrganizerIdAndEventId(
    organizerId: string,
    eventId: string,
    options?: {
      serialize?: boolean;
      withStats?: boolean;
    },
  ) {
    const trackingLinks = await db.query.trackingLinksTable.findMany({
      columns: options?.serialize
        ? {
            id: true,
            title: true,
            stats: true,
            link: true,
            eventId: true,
            description: true,
            createdAt: true,
          }
        : undefined,
      where: and(
        eq(trackingLinksTable.organizerId, organizerId),
        eq(trackingLinksTable.eventId, eventId),
      ),
    });

    let stats;
    if (options?.withStats) {
      // Calculate total revenue using SQL aggregation
      const [totalRevenueResult] = await db
        .select({
          totalRevenue: sql<number>`COALESCE(SUM((${trackingLinksTable.stats}->>'totalRevenueAmount')::numeric), 0)::integer`,
        })
        .from(trackingLinksTable)
        .where(
          and(
            eq(trackingLinksTable.organizerId, organizerId),
            eq(trackingLinksTable.eventId, eventId),
          ),
        );

      const totalRevenue = Number(totalRevenueResult?.totalRevenue || 0);

      stats = {
        totalRevenue,
        totalTrackingLinks: trackingLinks.length,
      };
    }

    return {
      trackingLinks,
      stats,
    };
  }

  export async function updateByEventIdAndLink(
    eventId: string,
    link: string,
    payload: UpdateTrackingLink,
    options?: {
      tx?: DBTransaction;
    },
  ) {
    const queryBuilder = options?.tx ?? db;

    try {
      const [updatedTrackingLink] = await queryBuilder
        .update(trackingLinksTable)
        .set({
          ...payload,
          stats: sql`COALESCE(${trackingLinksTable.stats}, '{}'::jsonb) || ${JSON.stringify(payload.stats)}::jsonb`,
        })
        .where(and(eq(trackingLinksTable.eventId, eventId), eq(trackingLinksTable.link, link)))
        .returning();

      logger.audit("Tracking link updated", {
        module: "trackingLink",
        action: "updateByEventIdAndLink",
        trackingLink: updatedTrackingLink,
      });

      return updatedTrackingLink;
    } catch (err) {
      logger.error("Error updating tracking link", {
        module: "trackingLink",
        action: "updateByEventIdAndLink",
        error: err,
      });
      throw err;
    }
  }

  export async function updateById(
    id: string,
    payload: UpdateTrackingLink,
    options?: {
      tx?: DBTransaction;
    },
  ) {
    const queryBuilder = options?.tx ?? db;

    try {
      const [updatedTrackingLink] = await queryBuilder
        .update(trackingLinksTable)
        .set({
          ...payload,
          stats: sql`COALESCE(${trackingLinksTable.stats}, '{}'::jsonb) || ${JSON.stringify(payload.stats)}::jsonb`,
        })
        .where(eq(trackingLinksTable.id, id))
        .returning();

      logger.audit("Tracking link updated by ID", {
        module: "trackingLink",
        action: "updateById",
        trackingLink: updatedTrackingLink,
      });

      return updatedTrackingLink;
    } catch (err) {
      logger.error("Error updating tracking link by ID", {
        module: "trackingLink",
        action: "updateById",
        error: err,
      });
      throw err;
    }
  }
}
