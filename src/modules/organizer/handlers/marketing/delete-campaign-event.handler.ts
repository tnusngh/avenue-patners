import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { CampaignService } from "@/db/services/campaign.service";
import { CampaignStatus } from "@/db/schema";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";

export const deleteCampaignEventHandler = factory.createHandlers(
  PermissionGuards.marketing.campaigns.update(),
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
      campaignId: z.string().uuid(),
      eventId: z.string().uuid(),
    }),
  ),
  async (c) => {
    const { organizerId, campaignId, eventId } = c.req.valid("param");

    try {
      // Check if campaign exists and can be updated
      const existingCampaign = await CampaignService.getById(campaignId);

      if (!existingCampaign) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "Campaign not found",
          }),
        });
      }

      // Prevent updates on sent campaigns
      if (existingCampaign.status === CampaignStatus.SENT) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Cannot update a sent campaign",
          }),
        });
      }

      // Check if event exists in campaign
      const existingAssociation = await CampaignService.getEventAssociation(campaignId, eventId);

      if (!existingAssociation) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "Event not found in campaign",
          }),
        });
      }

      await CampaignService.deleteEvent(campaignId, eventId);

      logger.info("Event removed from campaign successfully", {
        module: "marketing",
        action: "handler:deleteCampaignEventHandler",
        campaignId,
        eventId,
        organizerId,
        userId: c.get("user").id,
      });

      return c.json(
        {
          message: "Event removed from campaign successfully",
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error removing event from campaign", {
        module: "marketing",
        error: err,
        action: "handler:deleteCampaignEventHandler",
        campaignId,
        eventId,
        organizerId,
        userId: c.get("user").id,
      });

      // Handle service-specific errors
      if (err && typeof err === "object" && "message" in err) {
        if (err.message === "Event not found in campaign") {
          throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
            res: c.json({
              message: "Event not found in campaign",
            }),
          });
        }
      }

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal Server Error",
        }),
      });
    }
  },
);
