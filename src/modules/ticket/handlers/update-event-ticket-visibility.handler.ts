import factory from "@/lib/factory";
import { createEventIdExtractor, customZValidator, PermissionGuards } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { EventTicketService } from "@/db/services/event-ticket.service";

export const updateEventTicketVisibilityHandler = factory.createHandlers(
  PermissionGuards.events.tickets.update({ getEventId: createEventIdExtractor("body") }),
  customZValidator(
    "json",
    z.object({
      ticketId: z.string().uuid(),
      eventId: z.string().uuid(),
      isPublic: z.boolean(),
    }),
  ),
  async (c) => {
    try {
      const { isPublic, ticketId, eventId } = c.req.valid("json");

      const ticket = await EventTicketService.getById(ticketId);

      if (!ticket) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "Ticket not found" }),
        });
      }

      if (ticket.eventId !== eventId) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({ message: "Ticket does not belong to event" }),
        });
      }

      await EventTicketService.updateById(ticketId, {
        isPublic,
      });

      return c.json({ message: "Ticket visibility updated successfully" });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error updating event ticket visibility", {
        module: "ticket",
        action: "UpdateEventTicketVisibilityHandler",
        error: err,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
