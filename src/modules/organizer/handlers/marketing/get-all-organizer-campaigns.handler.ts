import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { CampaignService } from "@/db/services/campaign.service";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";

export const getAllOrganizerCampaignsHandler = factory.createHandlers(
  PermissionGuards.marketing.campaigns.read(),
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
    }),
  ),
  customZValidator(
    "query",
    z.object({
      page: z
        .string()
        .transform((val) => parseInt(val))
        .optional(),
      limit: z
        .string()
        .transform((val) => parseInt(val))
        .optional(),
      searchQuery: z.string().optional(),
      sortBy: z.enum(["createdAt", "title", "type", "status"]).optional(),
      sortOrder: z.enum(["asc", "desc"]).optional(),
    }),
  ),
  async (c) => {
    const { organizerId } = c.req.valid("param");
    const { page = 1, limit = 10, searchQuery, sortBy, sortOrder } = c.req.valid("query");

    try {
      const result = await CampaignService.getByOrganizerId(organizerId, {
        serialize: true,
        page,
        limit,
        ...(searchQuery !== undefined && { searchQuery }),
        ...(sortBy !== undefined && { sortBy }),
        ...(sortOrder !== undefined && { sortOrder }),
      });

      return c.json({
        message: "Campaigns fetched successfully",
        payload: {
          campaigns: result.campaigns,
          meta: {
            pagination: result.pagination,
          },
        },
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error fetching campaigns", {
        module: "marketing",
        error: err,
        action: "handler:getAllOrganizerCampaignsHandler",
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
