import factory from "@/lib/factory";
import {
  customZValidator,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  getUserMiddleware,
} from "@/middlewares";
import StatusCodes from "@/config/status-codes";
import { z } from "zod";
import { enforceSameOrganizer } from "@/middlewares/enforce-same-organizer.middleware";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import { EventPromoService } from "@/db/services/event-promo.service";

const paramsSchema = z.object({
  eventId: z.string().uuid("Please provide a valid event ID"),
  organizerId: z.string().uuid("Please provide a valid organizer ID"),
});

export const getOrganizerEventPromoHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  customZValidator("param", paramsSchema),
  enforceSameOrganizer("params", "organizerId"),
  async (c) => {
    const { eventId, organizerId } = c.req.valid("param");
    try {
      const promos = await EventPromoService.getPromosByEventId(eventId, {
        serialize: true,
      });

      return c.json({
        message: "Event promos fetched successfully",
        payload: promos,
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error fetching event promos", {
        module: "organizer",
        error: err,
        eventId,
        organizerId,
        action: "handler:getOrganizerEventPromoHandler",
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
