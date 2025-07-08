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

export const patchOrganizerCampaignHandler = factory.createHandlers(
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
  customZValidator(
    "json",
    z
      .object({
        title: z.string().min(1, "Title cannot be empty").optional(),
        description: z.string().optional(),
        content: z.string().min(1, "Content cannot be empty").optional(),
        contactLists: z
          .string()
          .uuid("Please provide a valid contact list id")
          .array()
          .min(1, "At least one contact list is required")
          .optional(),
      })
      .refine((data) => Object.keys(data).length > 0, {
        message: "At least one field must be provided for update",
      }),
  ),
  async (c) => {
    const { organizerId, campaignId } = c.req.valid("param");
    try {
      const { title, description, content, contactLists } = c.req.valid("json");

      await CampaignService.update(campaignId, {
        title,
        description,
        content,
        contactListIds: contactLists,
      });

      logger.audit("Campaign updated successfully", {
        module: "marketing",
        action: "handler:patchOrganizerCampaignHandler",
        campaignId,
        organizerId,
        userId: c.get("user").id,
      });

      return c.json(
        {
          message: "Campaign updated successfully",
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (err: any) {
      logger.error("Error updating campaign", {
        module: "marketing",
        error: err,
        action: "handler:patchOrganizerCampaignHandler",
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
        message: "Something went wrong while updating the campaign",
      });
    }
  },
);
