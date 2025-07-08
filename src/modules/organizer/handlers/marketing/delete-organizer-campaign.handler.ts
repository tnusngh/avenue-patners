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

export const deleteOrganizerCampaignHandler = factory.createHandlers(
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
      // First, verify the campaign belongs to the organizer
      const existingCampaign = await CampaignService.getById(campaignId, { serialize: true });

      if (!existingCampaign || existingCampaign.organizerId !== organizerId) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          message: "Campaign not found",
        });
      }

      await CampaignService.deleteById(campaignId);

      logger.audit("Campaign deleted successfully", {
        module: "marketing",
        action: "handler:deleteOrganizerCampaignHandler",
        campaignId,
        organizerId,
        userId: c.get("user").id,
      });

      return c.json(
        {
          message: "Campaign deleted successfully",
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (err: any) {
      logger.error("Error deleting campaign", {
        module: "marketing",
        error: err,
        action: "handler:deleteOrganizerCampaignHandler",
        campaignId,
        organizerId,
        userId: c.get("user").id,
      });

      if (err.message === "Campaign not found") {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          message: "Campaign not found",
        });
      }

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        message: "Something went wrong while deleting the campaign",
      });
    }
  },
);
