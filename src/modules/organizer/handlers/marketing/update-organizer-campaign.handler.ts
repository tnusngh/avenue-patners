import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { CampaignService } from "@/db/services/campaign.service";
import { CampaignEventTargetAudience, CampaignIntention, CampaignType } from "@/db/schema";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";

export const patchOrganizerCampaignHandler = factory.createHandlers(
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
    z
      .object({
        title: z.string().min(1, "Title cannot be empty").optional(),
        description: z.string().optional(),
        content: z.string().min(1, "Content cannot be empty").optional(),
        type: z.nativeEnum(CampaignType, { message: "Please enter a valid type" }).optional(),
        subject: z.string().min(1, "Subject cannot be empty").optional(),
        intention: z
          .nativeEnum(CampaignIntention, { message: "Please enter a valid intention" })
          .optional(),
        contactLists: z
          .string()
          .uuid("Please provide a valid contact list id")
          .array()
          .min(1, "Contact lists array cannot be empty")
          .optional(),
        events: z
          .object({
            eventId: z
              .string({ message: "Please enter a valid event" })
              .uuid("Please provide a valid id"),
            targetAudience: z
              .nativeEnum(CampaignEventTargetAudience, {
                message: "Please select a valid target audience",
              })
              .default(CampaignEventTargetAudience.CUSTOMERS),
          })
          .array()
          .min(1, "Events array cannot be empty")
          .optional(),
      })
      .refine((data) => Object.keys(data).length > 0, {
        message: "At least one field must be provided for update",
      })
      .refine(
        (data) => {
          // If updating contactLists or events, ensure at least one is provided
          if (data.contactLists !== undefined || data.events !== undefined) {
            const hasContactLists = data.contactLists && data.contactLists.length > 0;
            const hasEvents = data.events && data.events.length > 0;
            return hasContactLists || hasEvents;
          }
          return true; // If not updating these fields, validation passes
        },
        {
          message: "At least one contact list or event must be selected",
          path: ["contactLists"],
        },
      )
      .refine(
        (data) => {
          // If both contactLists and events are provided, ensure at least one has content
          if (data.contactLists !== undefined && data.events !== undefined) {
            const hasContactLists = data.contactLists && data.contactLists.length > 0;
            const hasEvents = data.events && data.events.length > 0;
            return hasContactLists || hasEvents;
          }
          return true;
        },
        {
          message: "At least one contact list or event must be selected",
          path: ["events"],
        },
      )
      .refine(
        (data) => {
          // Ensure campaign type is provided if updating events or contact lists
          if ((data.events !== undefined || data.contactLists !== undefined) && !data.type) {
            return false;
          }
          return true;
        },
        {
          message: "Campaign type is required when updating events or contact lists",
          path: ["type"],
        },
      )
      .refine(
        (data) => {
          // If updating type, ensure it's compatible with existing data
          if (data.type && (data.events !== undefined || data.contactLists !== undefined)) {
            // For now, both EMAIL and SMS support both events and contact lists
            // This validation can be extended if there are type-specific restrictions
            return true;
          }
          return true;
        },
        {
          message: "Invalid campaign type for the provided data",
          path: ["type"],
        },
      ),
  ),
  async (c) => {
    const { organizerId, campaignId } = c.req.valid("param");
    try {
      const { title, description, content, contactLists, type, subject, intention, events } =
        c.req.valid("json");

      // Prepare the update payload
      const updatePayload = {
        title,
        description,
        content,
        type,
        subject,
        intention,
        contactListIds: contactLists,
        events,
      };

      await CampaignService.update(campaignId, updatePayload);

      logger.info("Campaign updated successfully", {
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
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error updating campaign", {
        module: "marketing",
        error: err,
        action: "handler:patchOrganizerCampaignHandler",
        campaignId,
        organizerId,
        userId: c.get("user").id,
      });

      if (err && typeof err === "object" && "message" in err) {
        if (err.message === "Campaign not found") {
          throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
            res: c.json({
              message: "Campaign not found",
            }),
          });
        }

        if (err.message === "Cannot update a sent campaign") {
          throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
            res: c.json({
              message: "Cannot update a sent campaign",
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
