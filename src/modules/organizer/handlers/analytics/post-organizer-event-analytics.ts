import factory from "@/lib/factory";
import {
  customZValidator,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  getUserMiddleware,
} from "@/middlewares";
import { z } from "zod";
import { enforceSameOrganizer } from "@/middlewares/enforce-same-organizer.middleware";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { EventService } from "@/db/services/event.service";

/**
 * Frontend will request the events with ids, and we'll send the stats which we have in our db.
 *
 * This is implemented in this way because frontend will get other data from tiny bird directly and merge
 * the response of this API with tiny bird's API
 */
export const postOrganizerEventAnalytics = factory.createHandlers(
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
      eventIds: z
        .string()
        .uuid("Please enter a valid event id")
        .array()
        .min(1, "Please add at least one event"),
    }),
  ),
  async (c) => {
    const { organizerId } = c.req.valid("param");
    const { eventIds } = c.req.valid("json");

    try {
      const results = await Promise.all(
        eventIds.map(async (eventId) => {
          const event = await EventService.getById(eventId);
          return {
            id: event?.id ?? eventId,
            name: event?.name ?? null,
            flyer: event?.flyer ?? null,
            ticketsSold: event?.stats.totalTicketsSold ?? null,
            totalRevenue: event?.stats.totalOrganizerEarnings ?? null,
            totalTicketsAmount: event?.stats.totalTicketsAmount ?? null,
          };
        }),
      );

      return c.json({
        message: "Event analytics fetched successfully",
        payload: results,
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Can't get event analytics", {
        module: "organizer",
        action: "handler:getOrganizerEventAnalytics",
        error: err,
        organizerId,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
