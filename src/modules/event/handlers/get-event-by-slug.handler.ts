import factory from "@/lib/factory";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { EventService } from "@/db/services/event.service";

/**
 * @description Get an event by slug
 * @param c - The context object
 * @returns The event
 */
export const getEventBySlugHandler = factory.createHandlers(
  zValidator("param", z.object({ slug: z.string() })),
  async (c) => {
    try {
      const slug = c.req.valid("param").slug;
      if (!slug) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          message: "Slug is required",
        });
      }

      const event = await EventService.getBySlug(slug, {
        serialize: true,
        withOrganizer: true,
        withLineUps: true,
        withTickets: true,
      });

      if (!event) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          message: "Event not found",
        });
      }

      return c.json(
        { message: "Event fetched successfully", payload: event },
        StatusCodes.HTTP_200_OK,
      );
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }
      logger.error("Error fetching event by slug in getEventBySlugHandler", {
        module: "event",
        action: "handler:getEventBySlugHandler",
        error: err instanceof Error ? err.message : "Unknown error",
      });
      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal Server Error" }),
      });
    }
  },
);
