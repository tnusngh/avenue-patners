import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";
import factory from "@/lib/factory";
import { getUserMiddleware } from "@/middlewares";
import { TeamService } from "@/db/services/team.service";
import logger from "@/lib/logger";

export const getTeamMembersHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  async (c) => {
    try {
      const organizerId = c.req.query("organizerId") || c.req.param("organizerId");
      const eventId = c.req.query("eventId") || c.req.param("eventId");

      if (!organizerId) {
        return c.json({ error: "Missing organizerId" }, 400);
      }

      const members = await TeamService.getTeamMembers({
        organizerId,
        eventId,
      });

      return c.json({ members });
    } catch (err) {
      logger.error("Failed to fetch team members", {
        module: "organizer",
        error: err,
        action: "handler:getTeamMembersHandler",
      });
      return c.json({ error: "Internal server error" }, 500);
    }
  },
);
