import factory from "@/lib/factory";
import { createEventIdExtractor, customZValidator, PermissionGuards } from "@/middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { EventService } from "@/db/services/event.service";

export const getEventStatsHandler = factory.createHandlers(
  PermissionGuards.events.read({ getEventId: createEventIdExtractor("body") }),
  customZValidator(
    "json",
    z.object({
      organizerId: z.string().uuid(),
      eventId: z.string().uuid(),
    }),
  ),
  async (c) => {
    try {
      const { eventId } = c.req.valid("json");

      const event = await EventService.getById(eventId);

      if (!event) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "Event not found" }),
        });
      }

      return c.json({
        message: "Event stats fetched successfully",
        payload: {
          totalCheckedIn: event?.stats?.totalCheckedIn || 0,
          totalTickets: event?.stats?.totalTicketsAmount || 0,
          totalTicketsSold: event?.stats?.totalTicketsSold || 0,
          totalPending: (event?.stats?.totalTicketsSold || 0) - (event?.stats?.totalCheckedIn || 0),
          totalRevenue: event?.stats?.totalOrganizerEarnings || 0,
        },
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error getting event stats", {
        module: "event",
        action: "handler:getEventStatsHandler",
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
