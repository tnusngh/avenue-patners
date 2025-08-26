import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { CampaignService } from "@/db/services/campaign.service";
import { CampaignEventTargetAudience, CampaignIntention, CampaignType } from "@/db/schema";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";

export const postOrganizerCampaignHandler = factory.createHandlers(
  PermissionGuards.marketing.campaigns.create(),
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
    }),
  ),
  customZValidator(
    "json",
    z
      .object({
        title: z.string({ message: "Please enter a title" }).min(1, "Title is required"),
        description: z.string().optional(),
        content: z.string({ message: "Please enter content" }).min(1, "Content is required"),
        type: z.nativeEnum(CampaignType, { message: "Please enter a valid type" }),
        subject: z.string({ message: "Please enter a subject" }).min(1, "Subject is required"),
        intention: z.nativeEnum(CampaignIntention, { message: "Please enter a valid intention" }),
        contactLists: z
          .string({ message: "Please enter a valid contact list" })
          .uuid("Please provide a valid id")
          .array()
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
          .optional(),
      })
      .refine(
        (data) => {
          const hasContactLists = data.contactLists && data.contactLists.length > 0;
          const hasEvents = data.events && data.events.length > 0;
          return hasContactLists || hasEvents;
        },
        {
          message: "At least one contact list or event must be selected",
          path: ["contactLists"], // This will show the error on the contactLists field
        },
      ),
  ),
  async (c) => {
    const { organizerId } = c.req.valid("param");
    try {
      const { title, description, content, contactLists, type, subject, intention, events } =
        c.req.valid("json");

      const newCampaign = await CampaignService.create({
        title,
        description,
        content,
        organizerId,
        contactListIds: contactLists || [],
        events: events || [],
        type,
        subject,
        intention,
      });

      logger.info("Campaign created successfully", {
        module: "marketing",
        action: "handler:postOrganizerCampaignHandler",
        campaignId: newCampaign.id,
        organizerId,
      });

      return c.json(
        {
          message: "Campaign created successfully",
        },
        {
          status: StatusCodes.HTTP_201_CREATED,
        },
      );
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error creating campaign", {
        module: "marketing",
        error: err,
        action: "handler:postOrganizerCampaignHandler",
        organizerId,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal Server Error",
        }),
      });
    }
  },
);
