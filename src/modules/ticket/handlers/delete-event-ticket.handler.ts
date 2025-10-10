import { HTTPException } from "hono/http-exception";
import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import StatusCodes from "@/config/status-codes";
import { logger } from "@typegoose/typegoose/lib/logSettings";
import { z } from "zod";
import { EventTicketService } from "@/db/services/event-ticket.service";
import { EventService } from "../../../db/services/event.service";

export const deleteEventTicketHandler = factory.createHandlers(
  PermissionGuards.events.tickets.delete(),
  customZValidator(
    "json",
    z.object({
      ticketId: z
        .string({ message: "Ticket ID is required" })
        .uuid({ message: "Please provide a valid ticket ID" }),
    }),
  ),
  async (c) => {
    try {
      const { ticketId } = c.req.valid("json");

      const ticket = await EventTicketService.getById(ticketId);

      if (!ticket) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "Ticket not found" }),
        });
      }

      // if (ticket?.soldQuantity && ticket?.soldQuantity > 0) {
      //   throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
      //     res: c.json({ message: "This ticket has already been sold, you can't delete it" }),
      //   });
      // }

      const event = await EventService.getById(ticket.eventId, { withTickets: true });

      // atleast one ticket is required for event
      if (event?.tickets?.length && event?.tickets?.length <= 1) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({ message: "You can't delete the last ticket for an event" }),
        });
      }

      await EventTicketService.deleteById(ticketId);

      return c.json({
        message: "Event ticket deleted successfully",
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error deleting event ticket", {
        module: "ticket",
        action: "deleteEventTicketHandler",
        error: err,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        message: "Internal server error",
      });
    }
  },
);
