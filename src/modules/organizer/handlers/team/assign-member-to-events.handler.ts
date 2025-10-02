import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares/validate-request.middleware";
import { TeamService } from "@/db/services/team.service";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { requirePermission } from "@/middlewares/enforce-permission.middleware";
import { PermissionKey } from "@/constants/permissions";
import { z } from "zod";

const assignMemberToEventsSchema = z.object({
  memberId: z.string().uuid("Invalid member ID format"),
  eventIds: z
    .array(z.string().uuid("Invalid event ID format"))
    .min(1, "At least one event ID is required"),
});

const assignMemberToEventsParamSchema = z.object({
  organizerId: z.string().uuid("Invalid organizer ID format"),
});

/**
 * Assign a team member to specific events (for Event Staff role)
 *
 * @route POST /organizer/:organizerId/team/assign-events
 * @access Requires TEAM_MANAGE permission
 */
export const assignMemberToEventsHandler = factory.createHandlers(
  requirePermission(PermissionKey.TEAM_MANAGE),
  customZValidator("param", assignMemberToEventsParamSchema),
  customZValidator("json", assignMemberToEventsSchema),
  async (c) => {
    try {
      const { organizerId } = c.req.valid("param");
      const { memberId, eventIds } = c.req.valid("json");

      const result = await TeamService.assignMemberToEvents({
        memberId,
        organizerId,
        eventIds,
      });

      logger.audit(`Assigned member ${memberId} to events`, {
        module: "team",
        action: "handler:assignMemberToEventsHandler",
        organizerId,
        memberId,
        eventIds,
        assignmentsCount: result.assignments.length,
      });

      return c.json(
        {
          message: result.message,
          payload: {
            memberId,
            eventIds,
            assignments: result.assignments,
            newAssignments: result.newAssignments,
          },
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }

      if (error instanceof Error) {
        if (error.message === "Member not found or not active") {
          throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
            res: c.json({
              message: "Team member not found or not active",
              errors: {
                memberId: "Team member not found or not active",
              },
            }),
          });
        }

        if (error.message === "Event Staff role not found") {
          throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
            res: c.json({
              message: "Event Staff role not found. Please create the role first.",
              errors: {
                role: "Event Staff role not found",
              },
            }),
          });
        }
      }

      logger.error("Error assigning member to events", {
        module: "organizer",
        action: "handler:assignMemberToEventsHandler",
        organizerId: c.req.valid("param").organizerId,
        error: error,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
