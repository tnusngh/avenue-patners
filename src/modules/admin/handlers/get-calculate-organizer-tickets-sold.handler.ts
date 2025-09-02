import { UserRole } from "@/db/schema";
import factory from "@/lib/factory";
import { enforceUserRoleMiddleware } from "@/middlewares/enforce-user-role.middleware";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { OrganizerService } from "../../../db/services/organizer.service";
import { EventService } from "../../../db/services/event.service";

export const getCalculateOrganizerTicketsSoldHandler = factory.createHandlers(
  enforceUserRoleMiddleware([UserRole.SUPER_ADMIN]),
  async (c) => {
    try {
      const organizers = await OrganizerService.getAll();

      for (const organizer of organizers) {
        const allEvents = await EventService.getAllByOrganizerId(organizer.id);

        let totalTicketsSold = 0;
        for (const event of allEvents.events) {
          totalTicketsSold += event.totalSoldTickets || 0;
        }

        await OrganizerService.updateById(organizer.id, {
          stats: {
            totalTicketsSold,
          },
        });
      }

      return c.json(
        { message: "Organizer tickets sold calculated successfully" },
        StatusCodes.HTTP_200_OK,
      );
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error calculating organizer tickets sold", {
        module: "admin",
        action: "getCalculateOrganizerTicketsSoldHandler",
        error: err,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
