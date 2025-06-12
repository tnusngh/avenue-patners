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
import { enforceSameOrganizer } from "@/middlewares/enforce-same-organizer.middleware";

export const getAllOrganizerEventsHandler = factory.createHandlers(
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
      filter: z.enum(["upcoming", "current", "deactivated", "past", "all"]).optional(),
    }),
  ),
  async (c) => {
    try {
      const { organizerId } = c.req.valid("param");
      const { page = 1, limit = 10, searchQuery, filter } = c.req.valid("query");

      const result = await EventService.getAllByOrganizerId(organizerId, {
        serialize: true,
        searchQuery,
        limit,
        page,
        filter,
      });

      return c.json({
        message: "Organizer events fetched successfully",
        payload: {
          events: result.events,
          meta: { pagination: result.pagination, counts: result.counts },
        },
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error fetching organizer events:", {
        module: "organizer",
        action: "handler:getAllOrganizerEventsHandler",
        error: err,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal Server Error" }),
      });
    }
  },
);
