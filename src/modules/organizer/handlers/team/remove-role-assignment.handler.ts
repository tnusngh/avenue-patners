import { z } from "zod";
import logger from "@/lib/logger";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";
import factory from "@/lib/factory";
import { getUserMiddleware } from "@/middlewares";
import { TeamService } from "@/db/services/team.service";

const removeRoleAssignmentSchema = z.object({
  userId: z.string().uuid(),
  organizerId: z.string().uuid(),
  roleIds: z.array(z.string().uuid()),
  eventId: z.string().uuid().optional(),
});

export const removeRoleAssignmentHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  async (c) => {
    try {
      const body = await c.req.json();
      const { userId, organizerId, roleIds, eventId } = removeRoleAssignmentSchema.parse(body);

      const result = await TeamService.removeRoleAssignments({
        userId,
        organizerId,
        roleIds,
        eventId,
      });

      if (result.removedCount === 0) {
        logger.warn("No active role assignments found to remove", {
          module: "organizer",
          userId,
          organizerId,
          roleIds,
          eventId,
          action: "handler:removeRoleAssignmentHandler",
        });
        return c.json({ message: "No active role assignments found to remove" }, 404);
      }

      return c.json({
        message: "Role assignments removed successfully",
        removedCount: result.removedCount,
      });
    } catch (err: any) {
      if (err instanceof z.ZodError) {
        logger.warn("Validation error in remove-role-assignment", {
          module: "organizer",
          issues: err.issues,
          action: "handler:removeRoleAssignmentHandler",
        });
        return c.json({ error: "Validation error", details: err.issues }, 400);
      }
      logger.error("Failed to remove role assignments", {
        module: "organizer",
        error: err,
        action: "handler:removeRoleAssignmentHandler",
      });
      return c.json({ error: "Internal server error" }, 500);
    }
  },
);
