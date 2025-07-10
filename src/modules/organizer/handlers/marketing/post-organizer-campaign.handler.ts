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
import { CampaignIntention, CampaignType } from "@/db/schema";

export const postOrganizerCampaignHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
    }),
  ),
  enforceSameOrganizer("params", "organizerId"),
  customZValidator(
    "json",
    z.object({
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
        .min(1, "At least one contact list is required"),
    }),
  ),
  async (c) => {
    const { organizerId } = c.req.valid("param");
    try {
      const { title, description, content, contactLists, type, subject, intention } =
        c.req.valid("json");

      const newCampaign = await CampaignService.create({
        title,
        description,
        content,
        organizerId,
        contactListIds: contactLists,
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
