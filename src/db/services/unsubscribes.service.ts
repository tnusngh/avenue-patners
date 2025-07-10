import { eq } from "drizzle-orm";
import logger from "../../lib/logger";
import { db } from "../connection";
import {
  campaignUnsubscribesTable,
  type DBTransaction,
  type NewCampaignUnsubscribe,
} from "../schema";

export namespace UnsubscribesService {
  export async function create(
    payload: NewCampaignUnsubscribe,
    options?: {
      tx?: DBTransaction;
    },
  ) {
    const queryBuilder = options?.tx || db;

    try {
      const [result] = await queryBuilder
        .insert(campaignUnsubscribesTable)
        .values({
          contactId: payload.contactId,
          campaignId: payload.campaignId,
          organizerId: payload.organizerId,
          unsubscribedAt: payload.unsubscribedAt,
        })
        .returning();

      logger.audit("Unsubscribe created", {
        module: "marketing",
        action: "unsubscribesService.create",
        payload,
      });

      return result;
    } catch (err) {
      logger.error("Error creating unsubscribe", {
        error: err,
        module: "marketing",
        action: "unsubscribesService.create",
        payload,
      });

      throw err;
    }
  }

  export async function getByContactId(contactId: string, options?: { tx?: DBTransaction }) {
    const queryBuilder = options?.tx || db;

    try {
      return await queryBuilder.query.campaignUnsubscribesTable.findMany({
        where: eq(campaignUnsubscribesTable.contactId, contactId),
      });
    } catch (err) {
      logger.error("Error fetching unsubscribes by contact ID", {
        error: err,
        module: "marketing",
        action: "unsubscribesService.getByContactId",
        contactId,
      });

      throw err;
    }
  }
}
