import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import { TeamService } from "@/db/services/team.service";

const removeRoleAssignmentSchema = z.object({
  userId: z.string().uuid(),
  roleId: z.string().uuid().optional(),
  eventId: z.string().uuid().optional(),
});

export const removeRoleAssignmentHandler = factory.createHandlers(
  PermissionGuards.team.manage(),
  customZValidator("json", removeRoleAssignmentSchema),
  customZValidator("param", z.object({ organizerId: z.string().uuid() })),
  async (c) => {
    let userId, roleId, eventId, organizerId;
    try {
      ({ organizerId } = c.req.valid("param"));
      ({ userId, roleId, eventId } = c.req.valid("json"));

      await TeamService.removeRoleAssignments({
        userId,
        organizerId,
        roleId,
        eventId,
      });

      return c.json({
        message: "Role assignments removed successfully",
      });
    } catch (err: any) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Failed to remove role assignments", {
        module: "organizer",
        action: "handler:removeRoleAssignmentHandler",
        error: err,
        input: { userId, roleId, eventId, organizerId },
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
