import factory from "@/lib/factory";
import { TeamService } from "@/db/services/team.service";
import logger from "@/lib/logger";
import { PermissionGuards, customZValidator } from "@/middlewares";
import { z } from "zod";

export const getTeamMembersHandler = factory.createHandlers(
  PermissionGuards.team.read(),
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
    }),
  ),
  customZValidator(
    "query",
    z.object({
      eventId: z.string().uuid().optional(),
      sortBy: z.enum(["firstName", "lastName", "phoneNumber", "createdAt"]).optional(),
      sortOrder: z.enum(["asc", "desc"]).optional(),
    }),
  ),
  async (c) => {
    try {
      const { organizerId } = c.req.valid("param");
      const { eventId, sortBy, sortOrder } = c.req.valid("query");

      const members = await TeamService.getTeamMembers({
        organizerId,
        eventId,
        ...(sortBy !== undefined && { sortBy }),
        ...(sortOrder !== undefined && { sortOrder }),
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
