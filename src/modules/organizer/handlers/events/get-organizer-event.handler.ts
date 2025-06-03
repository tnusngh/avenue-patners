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
import { EventTicketService } from "@/db/services/event-ticket.service";

export const getOrganizerEventHandler = factory.createHandlers(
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
    try {
      const { eventId } = c.req.valid("param");

      const event = await EventService.getById(eventId);

      if (!event) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "Event not found" }),
        });
      }

      const tickets = await EventTicketService.getByEventId(event.id, {
        serialize: true,
      });

      // NOTE: if we need to send ticket details in this API, then remove this logic and use tickets directly from DB

      const totalTickets = tickets.reduce((acc, ticket) => acc + ticket.quantity, 0);
      const totalSoldTickets = tickets.reduce(
        (acc, ticket) => acc + ticket.quantity - ticket.currentQuantity,
        0,
      );

      const transformedEvent = {
        ...event,
        totalTickets,
        totalSoldTickets,
      };

      return c.json(
        { message: "Organizer event fetched successfully", payload: transformedEvent },
        StatusCodes.HTTP_200_OK,
      );
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error fetching organizer event:", {
        module: "organizer",
        action: "handler:getOrganizerEventHandler",
        error: err,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal Server Error" }),
      });
    }
  },
);
