import factory from "@/lib/factory";
import {
  customZValidator,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  getUserMiddleware,
} from "@/middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { EventService } from "@/db/services/event.service";

export const getOrganizerEventsHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
    }),
  ),
  customZValidator(
    "query",
    z.object({
      page: z.number().optional(),
      limit: z.number().optional(),
      searchQuery: z.string().optional(),
    }),
  ),
  async (c) => {
    try {
      const { organizerId } = c.req.valid("param");
      const { page = 1, limit = 10, searchQuery } = c.req.valid("query");

      const result = await EventService.getByOrganizerId(organizerId, {
        serialize: true,
        searchQuery,
        limit,
        page,
      });

      return c.json({
        message: "Organizer events fetched successfully",
        payload: {
          events: result.events,
          meta: { pagination: result.pagination },
        },
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error fetching organizer events:", {
        module: "organizer",
        action: "handler:getOrganizerEventsHandler",
        error: err,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal Server Error" }),
      });
    }
  },
);
