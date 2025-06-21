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
import { EventService } from "@/db/services/event.service";
import { db } from "@/db/connection";
import logger from "@/lib/logger";

export const updateEventTicketQuantityHandler = factory.createHandlers(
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
    const { ticketId, operationType, amount } = c.req.valid("json");

    try {
      const ticket = await EventTicketService.getById(ticketId);

      if (!ticket) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "Ticket not found" }),
        });
      }

      const event = await EventService.getById(ticket.eventId);

      if (!event) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "Event not found" }),
        });
      }

      let newTicketAmount: number = ticket.quantity;
      let newTotalEventTicketsAmount: number = event?.stats?.totalTicketsAmount || 0; // total amount of tickets available in event
      if (operationType === "add") {
        newTicketAmount = ticket.quantity + amount;
        newTotalEventTicketsAmount = (event?.stats?.totalTicketsAmount || 0) + amount;
      } else if (operationType === "remove") {
        newTicketAmount = ticket.quantity - amount;
        newTotalEventTicketsAmount = (event?.stats?.totalTicketsAmount || 0) - amount;
      }

      if (!newTicketAmount || newTicketAmount < ticket.soldQuantity) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "New amount can't be less than sold tickets",
            errors: {
              amount: "New amount can't be less than sold tickets",
            },
          }),
        });
      }

      await db.transaction(async (tx) => {
        await EventTicketService.updateById(
          ticketId,
          {
            quantity: newTicketAmount,
          },
          {
            tx,
          },
        );

        await EventService.updateBySlug(
          event.slug,
          {
            stats: {
              totalTicketsAmount: newTotalEventTicketsAmount,
            },
          },
          {
            tx,
          },
        );
      });

      return c.json(
        {
          message: "Tickets updated successfully",
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (err) {
      if (err instanceof HTTPException) throw err;

      logger.error("Error updating event ticket quantity", {
        module: "organizer",
        action: "handler:updateEventTicketQuantityHandler",
        ticketId,
        operationType,
        amount,
        error: err,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
