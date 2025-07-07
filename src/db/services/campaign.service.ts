import logger from "@/lib/logger";
import { db } from "../connection";
import { campaignTable, type NewCampaign } from "../schema/marketing/campaign.db";
import { campaignContactListsTable } from "../schema/marketing/campaign_contact_lists.db";
import { eq, desc, count } from "drizzle-orm";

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

  export async function getByOrganizerId(
    organizerId: string,
    options?: {
      serialize?: boolean;
      page?: number;
      limit?: number;
    },
  ) {
    try {
      const { page = 1, limit = 10, serialize = false } = options || {};
      const offset = (page - 1) * limit;

      const campaigns = await db.query.campaignTable.findMany({
        columns: serialize
          ? {
              id: true,
              title: true,
              description: true,
              content: true,
              organizerId: true,
              status: true,
              createdAt: true,
            }
          : undefined,
        where: eq(campaignTable.organizerId, organizerId),
        orderBy: desc(campaignTable.createdAt),
        limit,
        offset,
      });

      // Get total count for pagination
      const [{ count: total }] = await db
        .select({ count: count() })
        .from(campaignTable)
        .where(eq(campaignTable.organizerId, organizerId));
      const totalPages = Math.ceil(total / limit);

      const result = {
        campaigns,
        pagination: {
          page,
          limit,
          totalItems: total,
          totalPages,
        },
      };

      return result;
    } catch (err) {
      logger.error("Error fetching campaigns by organizer ID", {
        module: "marketing",
        error: err,
        action: "service:CampaignService:getByOrganizerId",
        organizerId,
        options,
      });

      throw err;
    }
  }

  export async function getById(
    campaignId: string,
    options?: {
      serialize?: boolean;
    },
  ) {
    try {
      const { serialize = false } = options || {};

      const campaign = await db.query.campaignTable.findFirst({
        columns: serialize
          ? {
              id: true,
              title: true,
              description: true,
              content: true,
              organizerId: true,
              status: true,
              stats: true,
              createdAt: true,
              updatedAt: true,
            }
          : undefined,
        where: eq(campaignTable.id, campaignId),
        with: {
          campaignToContactLists: {
            columns: {},
            with: {
              contactList: {
                columns: {
                  id: true,
                  title: true,
                  description: true,
                  stats: true,
                },
              },
            },
          },
        },
      });

      if (!campaign) {
        return null;
      }

      // Extract contact lists from the nested relation structure
      const contactLists = campaign.campaignToContactLists.map((rel) => rel.contactList);

      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { campaignToContactLists, ...campaignData } = campaign;

      const result = {
        ...campaignData,
        contactLists,
      };

      logger.info("Campaign fetched successfully", {
        module: "marketing",
        action: "service:CampaignService:getById",
        campaignId,
      });

      return result;
    } catch (err) {
      logger.error("Error fetching campaign by ID", {
        module: "marketing",
        error: err,
        action: "service:CampaignService:getById",
        campaignId,

        options,
      });

      throw err;
    }
  }
}
