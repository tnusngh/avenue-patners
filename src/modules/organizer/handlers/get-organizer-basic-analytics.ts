import factory from "@/lib/factory";
import {
  customZValidator,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  getUserMiddleware,
} from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import { z } from "zod";
import { OrganizerService } from "@/db/services/organizer.service";
import StatusCodes from "@/config/status-codes";
import { EventService } from "@/db/services/event.service";
import { enforceSameOrganizer } from "@/middlewares/enforce-same-organizer.middleware";

export const getOrganizerBasicAnalytics = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  customZValidator("param", z.object({ organizerId: z.string().uuid() })),
  enforceSameOrganizer("params", "organizerId"),
  async (c) => {
    const { organizerId } = c.req.valid("param");
    try {
      const organizer = await OrganizerService.getById(organizerId);

      if (!organizer) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "Organizer not found" }),
        });
      }
      const totalRevenue = organizer?.analytics?.totalRevenueAmount;
      const totalEvents = await EventService.getEventCountByOrganizerId(organizerId);
      const currentEvents = await EventService.getAllByOrganizerId(organizerId, {
        filter: "current",
      });

      return c.json({
        message: "Organizer basic analytics card fetched successfully",
        payload: {
          totalRevenue,
          totalEvents,
          currentEvents: currentEvents.events.length,
          totalVisits: 0,
        },
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error fetching organizer basic analytics card:", {
        module: "organizer",
        action: "handler:getOrganizerBasicAnalyticsCard",
        error: err,
        organizerId: organizerId,
      });

      throw err;
    }
  },
);
