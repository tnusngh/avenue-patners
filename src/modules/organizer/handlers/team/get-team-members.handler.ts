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
      searchQuery: z.string().optional(),
      sortBy: z.enum(["name", "role", "eventAssigned"]).optional(),
      sortOrder: z.enum(["asc", "desc"]).optional(),
    }),
  ),
  async (c) => {
    try {
      const { organizerId } = c.req.valid("param");
      const { eventId, searchQuery, sortBy, sortOrder } = c.req.valid("query");

      const members = await TeamService.getTeamMembers({
        organizerId,
        eventId,
        searchQuery,
        sortBy,
        sortOrder,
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
