import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { z } from "zod";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";
import { TicketTransactionType } from "@/db/schema";

export const getOrganizerOnlineTicketsCount = factory.createHandlers(
  PermissionGuards.analytics.read(),
  customZValidator("param", z.object({ organizerId: z.string().uuid() })),
  async (c) => {
    const { organizerId } = c.req.valid("param");
    try {
      const onlineTicketsCount = await EventTicketTransactionService.getCountByOrganizerId(
        organizerId,
        {
          filter: TicketTransactionType.ONLINE,
        },
      );

      return c.json({
        message: "Organizer online tickets count fetched successfully",
        payload: {
          onlineTicketsCount,
        },
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error fetching organizer online tickets count", {
        module: "organizer",
        action: "handler:getOrganizerOnlineTicketsCount",
        error: err,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
