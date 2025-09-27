import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import { TeamService } from "@/db/services/team.service";
import { OrganizerService } from "../../../../db/services/organizer.service";

const deleteTeamMemberParamSchema = z.object({
  organizerId: z.string().uuid("Invalid organizer ID format"),
  memberId: z.string().uuid("Invalid member ID format"),
});

export const deleteTeamMemberHandler = factory.createHandlers(
  PermissionGuards.team.manage(),
  customZValidator("param", deleteTeamMemberParamSchema),
  async (c) => {
    let memberId, organizerId;
    try {
      ({ organizerId, memberId } = c.req.valid("param"));

      // Get the member details to check if it exists and if it's the owner
      const member = await TeamService.getMemberById(memberId, organizerId);
      if (!member) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "Team member not found",
          }),
        });
      }

      // Check if the member is already deleted
      if (member.deletedAt) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Team member is already deleted",
          }),
        });
      }

      // Get organizer details to check if it's the owner
      const organizerDetails = await OrganizerService.getById(organizerId);
      if (organizerDetails?.userId === member.userId) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "You cannot delete the organizer owner",
          }),
        });
      }

      // Delete the team member (soft delete with role unassignment)
      const result = await TeamService.deleteTeamMember({
        memberId,
        organizerId,
      });

      return c.json({
        message: "Team member deleted successfully",
        removedAssignments: result.removedCount,
        deletedAt: new Date().toISOString(),
      });
    } catch (err: any) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Failed to delete team member", {
        module: "organizer",
        action: "handler:deleteTeamMemberHandler",
        error: err,
        input: { memberId, organizerId },
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
