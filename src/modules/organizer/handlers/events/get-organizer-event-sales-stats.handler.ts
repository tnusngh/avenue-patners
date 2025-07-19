import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares";
import { z } from "zod";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { EventService } from "@/db/services/event.service";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";

export const getOrganizerEventSalesStatsHandler = factory.createHandlers(
  PermissionGuards.sales.read(),
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
      eventId: z.string().uuid(),
    }),
  ),
  async (c) => {
    const { organizerId, eventId } = c.req.valid("param");
    try {
      const event = await EventService.getById(eventId);

      if (!event) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "Event not found",
          }),
        });
      }

      return c.json({
        message: "Event stats fetched successfully",
        payload: {
          totalEarnings: event?.stats?.totalOrganizerEarnings || 0,
          totalRefundAmount: event?.stats?.totalRefundAmount || 0,
          successRate: event?.stats?.successRate || 0,
        },
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error getting organizer event stats", {
        module: "organizer",
        action: "handler:getOrganizerEventSalesStats",
        error: err,
        organizerId,
        eventId,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
