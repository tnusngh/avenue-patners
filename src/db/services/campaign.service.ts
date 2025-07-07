import logger from "@/lib/logger";
import { db } from "../connection";
import { campaignTable, type NewCampaign } from "../schema/marketing/campaign.db";
import { campaignContactListsTable } from "../schema/marketing/campaign_contact_lists.db";

type CreateCampaignPayload = NewCampaign & {
  contactListIds: string[];
};

export namespace CampaignService {
  export async function create(payload: CreateCampaignPayload) {
    try {
      const newCampaign = await db.transaction(async (tx) => {
        const [createdCampaign] = await tx
          .insert(campaignTable)
          .values({
            title: payload.title,
            description: payload.description,
            content: payload.content,
            organizerId: payload.organizerId,
          })
          .returning();

        const campaignContactLists = await tx
          .insert(campaignContactListsTable)
          .values(
            payload.contactListIds.map((contactListId) => ({
              campaignId: createdCampaign.id,
              contactListId,
            })),
          )
          .returning();

        return {
          ...createdCampaign,
          campaignContactLists,
        };
      });

      logger.audit("Campaign created", {
        module: "marketing",
        action: "service:CampaignService:create",
        campaignId: newCampaign.id,
        organizerId: payload.organizerId,
      });

      return newCampaign;
    } catch (err) {
      logger.error("Error creating campaign", {
        module: "marketing",
        error: err,
        action: "service:CampaignService:create",
        payload,
      });

      throw err;
    }
  }
}
