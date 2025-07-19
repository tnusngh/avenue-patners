import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";
import factory from "@/lib/factory";
import { getUserMiddleware, customZValidator } from "@/middlewares";
import { TeamService } from "@/db/services/team.service";

const assignRolesSchema = z.object({
  userId: z.string().uuid("Invalid user ID format"),
  roleIds: z
    .array(z.string().uuid("Invalid role ID format"))
    .min(1, "At least one role is required"),
  eventId: z.string().uuid("Invalid event ID format").optional(),
});

const assignRolesParamSchema = z.object({
  organizerId: z.string().uuid("Invalid organizer ID format"),
});

export const assignRolesHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  customZValidator("param", assignRolesParamSchema),
  customZValidator("json", assignRolesSchema),
  async (c) => {
    try {
      const { organizerId } = c.req.valid("param");
      const { userId, roleIds, eventId } = c.req.valid("json");

      const result = await TeamService.addTeamMember({
        userId,
        organizerId,
        roleIds,
        eventId,
      });

      if (result.assignments.length === 0) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({ message: result.message }),
        });
      }

      return c.json(
        {
          message: "Roles assigned successfully",
          assignedRoles: result.assignedRoles,
          skippedRoles: result.skippedRoles,
          assignments: result.assignments,
        },
        201,
      );
    } catch (err: any) {
      if (err.message === "User not found") {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "User not found" }),
        });
      }

      if (err.message === "One or more roles not found or do not belong to this organizer") {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "One or more roles not found or do not belong to this organizer",
          }),
        });
      }

      logger.error("Failed to assign roles", {
        module: "organizer",
        error: err.message || err,
        action: "handler:assignRolesHandler",
      });
      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
