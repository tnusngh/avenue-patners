import { z } from "zod";
import logger from "@/lib/logger";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";
import factory from "@/lib/factory";
import { getUserMiddleware } from "@/middlewares";
import { TeamService } from "@/db/services/team.service";

const updateTeamMemberSchema = z.object({
  organizerId: z.string().uuid("Invalid organizer ID format"),
  roleIds: z
    .array(z.string().uuid("Invalid role ID format"))
    .min(1, "At least one role is required"),
  eventId: z.string().uuid("Invalid event ID format").optional(),
});

export const updateTeamMemberHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  async (c) => {
    try {
      const userId = c.req.param("userId");
      const body = await c.req.json();
      const { organizerId, roleIds, eventId } = updateTeamMemberSchema.parse(body);

      if (!userId) {
        return c.json({ error: "User ID is required" }, 400);
      }

      const result = await TeamService.updateTeamMemberRoles({
        userId,
        organizerId,
        roleIds,
        eventId,
      });

      return c.json({
        message: "Team member roles updated successfully",
        deactivatedRoles: result.deletedCount,
        assignedRoles: result.newAssignments.length,
        assignments: result.newAssignments,
      });
    } catch (err: any) {
      if (err instanceof z.ZodError) {
        logger.warn("Validation error in update-team-member", {
          module: "organizer",
          issues: err.issues,
          action: "handler:updateTeamMemberHandler",
        });
        return c.json({ error: "Validation error", details: err.issues }, 400);
      }

      if (err.message === "One or more roles not found or do not belong to this organizer") {
        return c.json(
          { error: "One or more roles not found or do not belong to this organizer" },
          400,
        );
      }

      logger.error("Failed to update team member", {
        module: "organizer",
        error: err.message || err,
        action: "handler:updateTeamMemberHandler",
      });
      return c.json({ error: "Internal server error" }, 500);
    }
  },
);
