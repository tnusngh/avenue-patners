import factory from "@/lib/factory";
import { TeamService } from "@/db/services/team.service";
import logger from "@/lib/logger";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";

export const getTeamMembersHandler = factory.createHandlers(
  PermissionGuards.team.read(),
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
