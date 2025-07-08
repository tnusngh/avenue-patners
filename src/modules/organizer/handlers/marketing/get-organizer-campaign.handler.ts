import factory from "@/lib/factory";
import {
  customZValidator,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  enforceSameOrganizer,
  getUserMiddleware,
} from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { CampaignService } from "@/db/services/campaign.service";

export const getOrganizerCampaignHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
      campaignId: z.string().uuid(),
    }),
  ),
  enforceSameOrganizer("params", "organizerId"),
  async (c) => {
    const { organizerId, campaignId } = c.req.valid("param");

    try {
      const campaign = await CampaignService.getById(campaignId, {
        serialize: true,
      });

      if (!campaign) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "Campaign not found",
          }),
        });
      }

      return c.json({
        message: "Campaign fetched successfully",
        payload: campaign,
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error fetching campaign", {
        module: "marketing",
        error: err,
        action: "handler:getOrganizerCampaignHandler",
        organizerId,
        campaignId,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal Server Error",
        }),
      });
    }
  },
);
