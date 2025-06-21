import factory from "@/lib/factory";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import {
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  getUserMiddleware,
} from "@/middlewares";
import { z } from "zod";
import { customZValidator } from "@/middlewares/validate-request.middleware";
import { enforceSameOrganizer } from "@/middlewares/enforce-same-organizer.middleware";
import { EventTicketService } from "@/db/services/event-ticket.service";

export const updateEventTicketsHandler = factory.createHandlers(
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
      ticketId: z.string().uuid("Please provide a valid event ID"),
      operationType: z.enum(["add", "remove"], {
        required_error: "Please provide a valid operation type",
        invalid_type_error: "Operation type must be either 'add' or 'remove'",
      }),
      amount: z.number().int().positive("Amount must be a positive integer"),
    }),
  ),
  async (c) => {
    try {
      const { ticketId, operationType, amount } = c.req.valid("json");
      const ticket = await EventTicketService.getById(ticketId);

      if (!ticket) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "Ticket not found" }),
        });
      }

      const res = await EventTicketService.updateTicketQuantity(ticketId, operationType, amount);

      return c.json(
        {
          message: "Tickets updated successfully",
          payload: { res: res },
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (err) {
      if (err instanceof HTTPException) throw err;
      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
