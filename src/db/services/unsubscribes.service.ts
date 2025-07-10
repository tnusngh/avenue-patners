import logger from "../../lib/logger";
import { db } from "../connection";
import { campaignUnsubscribesTable, type NewCampaignUnsubscribe } from "../schema";

export namespace UnsubscribesService {
  export async function create(payload: NewCampaignUnsubscribe) {
    try {
      const [result] = await db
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
        action: "UnsubscribesService.create",
        payload,
      });

      return result;
    } catch (err) {
      logger.error("Error creating unsubscribe", {
        error: err,
        module: "marketing",
        action: "UnsubscribesService.create",
        payload,
      });

      throw err;
    }
  }
}
