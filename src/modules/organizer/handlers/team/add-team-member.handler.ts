import { z } from "zod";
import logger from "@/lib/logger";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";
import factory from "@/lib/factory";
import { getUserMiddleware } from "@/middlewares";
import { TeamService } from "@/db/services/team.service";

const addTeamMemberSchema = z.object({
  userId: z.string().uuid("Invalid user ID format"),
  organizerId: z.string().uuid("Invalid organizer ID format"),
  roleIds: z
    .array(z.string().uuid("Invalid role ID format"))
    .min(1, "At least one role is required"),
  eventId: z.string().uuid("Invalid event ID format").optional(),
});

export const addTeamMemberHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  async (c) => {
    try {
      const body = await c.req.json();
      const { userId, organizerId, roleIds, eventId } = addTeamMemberSchema.parse(body);

      const result = await TeamService.addTeamMember({
        userId,
        organizerId,
        roleIds,
        eventId,
      });

      if (result.assignments.length === 0) {
        return c.json(
          {
            message: result.message,
            existingAssignments: result.skippedRoles,
          },
          400,
        );
      }

      return c.json(
        {
          message: "Team member added successfully",
          assignedRoles: result.assignedRoles,
          skippedRoles: result.skippedRoles,
          assignments: result.assignments,
        },
        201,
      );
    } catch (err: any) {
      if (err instanceof z.ZodError) {
        logger.warn("Validation error in add-team-member", {
          module: "organizer",
          issues: err.issues,
        });
        return c.json({ error: "Validation error", details: err.issues }, 400);
      }

      if (err.message === "User not found") {
        return c.json({ error: "User not found" }, 404);
      }

      if (err.message === "One or more roles not found or do not belong to this organizer") {
        return c.json(
          { error: "One or more roles not found or do not belong to this organizer" },
          400,
        );
      }

      logger.error("Failed to add team member", {
        module: "organizer",
        error: err.message || err,
      });
      return c.json({ error: "Internal server error" }, 500);
    }
  },
);
