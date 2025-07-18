import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";

import logger from "@/lib/logger";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";
import factory from "@/lib/factory";
import { getUserMiddleware } from "@/middlewares";
import { customZValidator } from "@/middlewares";
import { TeamService } from "@/db/services/team.service";

const removeTeamMemberParamSchema = z.object({
  userId: z.string().uuid(),
  organizerId: z.string().uuid(),
});
const removeTeamMemberQuerySchema = z.object({
  eventId: z.string().uuid().optional(),
});

export const removeTeamMemberHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  customZValidator("param", removeTeamMemberParamSchema),
  customZValidator("query", removeTeamMemberQuerySchema),
  async (c) => {
    try {
      const { userId, organizerId } = c.req.valid("param");
      const { eventId } = c.req.valid("query");
      const currentUser = c.var.user;

      if (!currentUser?.id) {
        throw new HTTPException(StatusCodes.HTTP_401_UNAUTHORIZED, {
          res: c.json({ message: "User not authenticated" }),
        });
      }

      // Prevent self-removal
      if (currentUser.id === userId) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message:
              "You cannot remove yourself from the team. Self-removal is not allowed to prevent access lockout",
          }),
        });
      }

      // Check if removing this user would leave no system admin
      // Only check for organizer-level roles (eventId is null)
      if (!eventId) {
        // Get all users with system admin permission
        const usersWithSystemAdmin =
          await TeamService.getUsersWithSystemAdminPermission(organizerId);

        // Check if the user being removed is a system admin
        const userBeingRemoved = usersWithSystemAdmin.find((admin) => admin.userId === userId);

        // If user being removed is a system admin and they're the only one, prevent removal
        if (userBeingRemoved && usersWithSystemAdmin.length === 1) {
          throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
            res: c.json({
              message:
                "Cannot remove the last system administrator. At least one system administrator must remain to manage the organizer",
            }),
          });
        }
      }

      const result = await TeamService.removeTeamMember({
        userId,
        organizerId,
        eventId,
      });

      return c.json({
        message: "Team member removed successfully",
        removedAssignmentsCount: result.removedCount,
        scope: {
          organizerId,
          eventId: eventId || null,
        },
      });
    } catch (err: any) {
      if (err instanceof z.ZodError) {
        logger.warn("Validation error in remove-team-member", {
          module: "organizer",
          issues: err.issues,
        });
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({ message: "Validation error" }),
        });
      }

      logger.error("Failed to remove team member", { module: "organizer", error: err });
      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
