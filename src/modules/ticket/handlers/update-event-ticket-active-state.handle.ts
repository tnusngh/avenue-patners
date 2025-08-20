import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { EventTicketService } from "@/db/services/event-ticket.service";

export const updateEventTicketActiveStateHandler = factory.createHandlers(
  PermissionGuards.events.tickets.update(),
  customZValidator(
    "json",
    z.object({
      ticketId: z.string().uuid(),
      isActive: z.boolean(),
    }),
  ),
  async (c) => {
    try {
      const { ticketId, isActive } = c.req.valid("json");

      await EventTicketService.updateById(ticketId, {
        isActive,
      });

      return c.json({
        message: "Event ticket active state updated successfully",
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error updating event ticket active state", {
        module: "ticket",
        action: "updateEventTicketActiveStateHandler",
        error: err,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        message: "Internal server error",
      });
    }
  },
);
