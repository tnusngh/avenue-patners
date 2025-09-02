import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import { z } from "zod";
import { OrganizerService } from "@/db/services/organizer.service";
import StatusCodes from "@/config/status-codes";
import { EventService } from "@/db/services/event.service";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";

export const getOrganizerBasicStats = factory.createHandlers(
  PermissionGuards.organizer.statsRead({ enforceOrganizerLevel: true }),
  customZValidator("param", z.object({ organizerId: z.string().uuid() })),
  async (c) => {
    const { organizerId } = c.req.valid("param");
    try {
      const organizer = await OrganizerService.getById(organizerId);

      if (!organizer) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "Organizer not found" }),
        });
      }
      const totalRevenue = organizer?.stats?.totalRevenueAmount;
      const totalEvents = await EventService.getEventCountByOrganizerId(organizerId);
      const currentEvents = await EventService.getAllByOrganizerId(organizerId, {
        filter: "upcoming",
        userRole: c.var.user?.role, // Pass userRole for super admin bypass
      });
      const totalTicketsSold = organizer?.stats?.totalTicketsSold;

      return c.json({
        message: "Organizer basic stats card fetched successfully",
        payload: {
          totalRevenue,
          totalEvents,
          currentEvents: currentEvents.events.length,
          totalVisits: 0,
          totalTicketsSold,
        },
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error fetching organizer basic stats", {
        module: "organizer",
        action: "handler:getOrganizerBasicStats",
        error: err,
        organizerId: organizerId,
      });

      throw err;
    }
  },
);
