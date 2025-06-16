import factory from "@/lib/factory";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { OrganizerService } from "@/db/services/organizer.service";
import { EventService } from "@/db/services/event.service";
import { redis } from "@/db/connection";

/**
 * @description Get an organizer by slug
 * @param c - The context object
 * @returns The organizer
 * Caching is done on handler level, not on service level, change it if needed
 * TODO: Invalidate cache on 2 conditions:
 * 1. Organizer is updated / deleted
 * 2. Event related to Organizer is added / updated / deleted
 */
export const getOrganizerBySlugHandler = factory.createHandlers(
  zValidator("param", z.object({ slug: z.string() })),
  zValidator(
    "query",
    z.object({
      page: z.number().optional(),
      limit: z.number().optional(),
      searchQuery: z.string().optional(),
    }),
  ),
  async (c) => {
    try {
      const slug = c.req.valid("param").slug;
      const { page = 1, limit = 10, searchQuery } = c.req.valid("query");

      if (!slug) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          message: "Slug is required",
        });
      }

      const cachedOrganizer = await redis.get(`organizer:${slug}`);
      if (cachedOrganizer) {
        logger.info("Fetched organizer info from cache", {
          module: "organizer",
          action: "handler:getOrganizerBySlugHandler",
          organizerSlug: slug,
        });
        return c.json(JSON.parse(cachedOrganizer), StatusCodes.HTTP_200_OK);
      }

      const organizer = await OrganizerService.getBySlug(slug, {
        serialize: true,
        withSocials: true,
      });

      if (!organizer) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          message: "Organizer not found",
        });
      }

      const response = {
        message: "Organizer fetched successfully",
        payload: {
          ...organizer,
          events: await EventService.getAll({
            activeOnly: true,
            publicOnly: true,
            organizerId: organizer.id,
            limit,
            page,
            searchQuery,
            serialize: true,
            liveOnly: false,
          }),
        },
      };

      await redis.set(`organizer:${organizer.slug}`, JSON.stringify(response), {
        EX: 60 * 60 * 6, // 6 hours
      });

      return c.json(response, StatusCodes.HTTP_200_OK);
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }
      logger.error("Error fetching organizer by slug in getOrganizerBySlugHandler", {
        module: "event",
        action: "handler:getOrganizerBySlugHandler",
        error: err,
      });
      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal Server Error" }),
      });
    }
  },
);
