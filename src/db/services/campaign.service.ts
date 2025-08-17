import logger from "@/lib/logger";
import { db } from "../connection";
import {
  campaignTable,
  type UpdateCampaign,
  type NewCampaign,
} from "../schema/marketing/campaign.db";
import { campaignContactListsTable } from "../schema/marketing/campaign_contact_lists.db";
import { contactListsTable } from "../schema/marketing/contact_lists.db";
import { eq, desc, count, and, isNull, sql, inArray } from "drizzle-orm";
import { type DBTransaction } from "../schema";

type CreateCampaignPayload = NewCampaign & {
  contactListIds: string[];
};

type UpdateCampaignPayload = UpdateCampaign & {
  contactListIds?: string[];
};

export namespace CampaignService {
  export async function create(payload: CreateCampaignPayload) {
    try {
      const newCampaign = await db.transaction(async (tx) => {
        // Calculate stats from contact lists
        let totalContacts = 0;
        let totalSubscribed = 0;

        if (payload.contactListIds.length > 0) {
          const contactLists = await tx.query.contactListsTable.findMany({
            where: inArray(contactListsTable.id, payload.contactListIds),
            columns: { stats: true },
          });

          // Aggregate stats from all contact lists
          contactLists.forEach((contactList) => {
            totalContacts += contactList.stats?.totalContacts || 0;
            totalSubscribed += contactList.stats?.totalSubscribed || 0;
          });
        }

        // Determine initial stats based on campaign type
        const initialStats = {
          emailsSent: 0,
          smsSent: 0,
          totalContacts,
          totalSubscribed,
        };

        const [createdCampaign] = await tx
          .insert(campaignTable)
          .values({
            title: payload.title,
            description: payload.description,
            content: payload.content,
            organizerId: payload.organizerId,
            type: payload.type,
            subject: payload.subject,
            intention: payload.intention,
            stats: initialStats,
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

  export async function update(
    campaignId: string,
    payload: UpdateCampaignPayload,
    options?: {
      tx: DBTransaction;
    },
  ) {
    const queryBuilder = options?.tx || db;

    try {
      // Separate contactListIds from other updates
      const { contactListIds, ...campaignUpdates } = payload;

      // Prepare the update object
      const updateData = {
        ...campaignUpdates,
        ...(payload.stats && {
          stats: sql`COALESCE(${campaignTable.stats}, '{}'::jsonb) || ${JSON.stringify(payload.stats)}::jsonb`,
        }),
        updatedAt: new Date(),
      };

      // Update the campaign
      const [updatedCampaign] = await db
        .update(campaignTable)
        .set(updateData)
        .where(and(eq(campaignTable.id, campaignId), isNull(campaignTable.deletedAt)))
        .returning();

      if (!updatedCampaign) {
        throw new Error("Campaign not found");
      }

      // Handle contact list IDs if provided
      if (contactListIds !== undefined) {
        await queryBuilder.transaction(async (tx) => {
          // Delete existing contact list associations
          await tx
            .delete(campaignContactListsTable)
            .where(eq(campaignContactListsTable.campaignId, campaignId));

          // Insert new contact list associations
          if (contactListIds.length > 0) {
            await tx.insert(campaignContactListsTable).values(
              contactListIds.map((contactListId) => ({
                campaignId,
                contactListId,
              })),
            );
          }
        });
      }

      logger.audit("Campaign updated", {
        module: "marketing",
        action: "service:CampaignService:update",
        campaignId,
        organizerId: updatedCampaign.organizerId,
        payload,
      });

      return updatedCampaign;
    } catch (err) {
      logger.error("Error updating campaign", {
        module: "marketing",
        error: err,
        action: "service:CampaignService:update",
        campaignId,
        payload,
      });

      throw err;
    }
  }

  export async function deleteById(campaignId: string) {
    try {
      const [deletedCampaign] = await db
        .update(campaignTable)
        .set({
          deletedAt: new Date(),
        })
        .where(and(eq(campaignTable.id, campaignId), isNull(campaignTable.deletedAt)))
        .returning();

      if (!deletedCampaign) {
        throw new Error("Campaign not found");
      }

      logger.audit("Campaign deleted", {
        module: "marketing",
        action: "service:CampaignService:deleteById",
        campaignId,
        organizerId: deletedCampaign.organizerId,
      });

      return deletedCampaign;
    } catch (err) {
      logger.error("Error deleting campaign", {
        module: "marketing",
        error: err,
        action: "service:CampaignService:deleteById",
        campaignId,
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
              status: true,
              createdAt: true,
              type: true,
              stats: true,
              sentAt: true,
            }
          : undefined,
        where: and(eq(campaignTable.organizerId, organizerId), isNull(campaignTable.deletedAt)),
        orderBy: desc(campaignTable.createdAt),
        limit,
        offset,
      });

      // Get total count for pagination
      const [{ count: total }] = await db
        .select({ count: count() })
        .from(campaignTable)
        .where(and(eq(campaignTable.organizerId, organizerId), isNull(campaignTable.deletedAt)));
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
              type: true,
            }
          : undefined,
        where: and(eq(campaignTable.id, campaignId), isNull(campaignTable.deletedAt)),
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
