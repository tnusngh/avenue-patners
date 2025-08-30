import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { CampaignService } from "@/db/services/campaign.service";
import { CampaignEventTargetAudience, CampaignStatus } from "@/db/schema";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";

export const addCampaignEventHandler = factory.createHandlers(
  PermissionGuards.marketing.campaigns.update(),
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
      campaignId: z.string().uuid(),
    }),
  ),
  customZValidator(
    "json",
    z.object({
      eventId: z.string().uuid("Please provide a valid event id"),
      targetAudience: z
        .nativeEnum(CampaignEventTargetAudience, {
          message: "Please select a valid target audience",
        })
        .default(CampaignEventTargetAudience.CUSTOMERS),
    }),
  ),
  async (c) => {
    const { organizerId, campaignId } = c.req.valid("param");
    const { eventId, targetAudience } = c.req.valid("json");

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

      // Check if event already exists in campaign
      const existingAssociation = await CampaignService.getEventAssociation(campaignId, eventId);

      if (existingAssociation) {
        throw new HTTPException(StatusCodes.HTTP_409_CONFLICT, {
          res: c.json({
            message: "Event already exists in campaign",
          }),
        });
      }

      await CampaignService.addEvent(campaignId, eventId, targetAudience);

      logger.info("Event added to campaign successfully", {
        module: "marketing",
        action: "handler:addCampaignEventHandler",
        campaignId,
        eventId,
        targetAudience,
        organizerId,
        userId: c.get("user").id,
      });

      return c.json(
        {
          message: "Event added to campaign successfully",
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error adding event to campaign", {
        module: "marketing",
        error: err,
        action: "handler:addCampaignEventHandler",
        campaignId,
        eventId,
        targetAudience,
        organizerId,
        userId: c.get("user").id,
      });

      // Handle service-specific errors (if any)
      if (err && typeof err === "object" && "message" in err) {
        // Add any specific service errors here if needed
      }

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal Server Error",
        }),
      });
    }
  },
);
