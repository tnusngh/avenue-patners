import factory from "@/lib/factory";
import {
  customZValidator,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  getUserMiddleware,
} from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import { z } from "zod";
import StatusCodes from "@/config/status-codes";
import { EventTicketService } from "@/db/services/event-ticket.service";
import { enforceSameOrganizer } from "@/middlewares/enforce-same-organizer.middleware";

export const getOrganizerEventTicketsHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
      eventId: z.string().uuid(),
    }),
  ),
  enforceSameOrganizer("params", "organizerId"),
  async (c) => {
    const { organizerId, eventId } = c.req.valid("param");
    try {
      const tickets = await EventTicketService.getByEventId(eventId, {
        serialize: true,
      });

      return c.json({
        message: "Organizer event tickets fetched successfully",
        payload: {
          tickets: tickets,
        },
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error fetching organizer event tickets:", {
        module: "organizer",
        action: "handler:getOrganizerEventTicketsHandler",
        error: err,
        organizerId: organizerId,
        eventId: eventId,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal Server Error" }),
      });
    }
  },
);

