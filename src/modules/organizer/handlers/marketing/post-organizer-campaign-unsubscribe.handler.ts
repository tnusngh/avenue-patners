import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { UnsubscribesService } from "@/db/services/unsubscribes.service";
import { CampaignService } from "@/db/services/campaign.service";
import { db } from "@/db/connection";

export const postOrganizerCampaignUnsubscribeHandler = factory.createHandlers(
  customZValidator(
    "json",
    z.object({
      contactId: z.string().uuid(),
      campaignId: z.string().uuid().optional(),
      organizerId: z.string().uuid().optional(),
    }),
  ),
  async (c) => {
    const { contactId, campaignId, organizerId } = c.req.valid("json");

    try {
      await db.transaction(async (tx) => {
        await UnsubscribesService.create(
          {
            contactId,
            campaignId: campaignId || null,
            organizerId: organizerId || null,
          },
          { tx },
        );

        if (campaignId) {
          const campaign = await CampaignService.getById(campaignId);

          await CampaignService.update(
            campaignId,
            {
              stats: { totalSubscribed: (campaign?.stats?.totalSubscribed || 0) - 1 },
            },
            {
              tx,
            },
          );
        }
      });

      return c.json(
        {
          message: "Successfully unsubscribed from campaign",
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error unsubscribing from campaign", {
        error: err,
        module: "marketing",
        action: "postOrganizerCampaignUnsubscribeHandler",
        payload: {
          contactId,
          campaignId,
          organizerId,
        },
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
