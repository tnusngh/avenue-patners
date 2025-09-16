import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { z } from "zod";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";
import { TicketTransactionType } from "@/db/schema";

export const getOrganizerOnlineCustomersCount = factory.createHandlers(
  PermissionGuards.analytics.read(),
  customZValidator("param", z.object({ organizerId: z.string().uuid() })),
  customZValidator(
    "query",
    z.object({ eventId: z.string().uuid("eventId must be a valid UUID").optional() }),
  ),
  async (c) => {
    const { organizerId } = c.req.valid("param");
    const { eventId } = c.req.valid("query");

    try {
      let onlineCustomersCount;
      if (eventId) {
        onlineCustomersCount = await EventTicketTransactionService.getTransactionAmountByEventId(
          eventId,
          {
            filter: TicketTransactionType.ONLINE,
          },
        );
      } else {
        onlineCustomersCount = await EventTicketTransactionService.getCustomerCountByOrganizerId(
          organizerId,
          {
            filter: TicketTransactionType.ONLINE,
          },
        );
      }

      return c.json({
        message: "Organizer online customers count fetched successfully",
        payload: {
          onlineCustomersCount,
        },
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error fetching organizer online customers count", {
        module: "organizer",
        action: "handler:getOrganizerOnlineCustomersCount",
        error: err,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
