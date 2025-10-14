import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares";
import { TeamService } from "@/db/services/team.service";
import { REGEX_PATTERNS } from "@/constants/regex-patterns";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";

const updateTeamMemberDetailsSchema = z.object({
  firstName: z.string().min(1).max(100).trim().optional(),
  lastName: z.string().max(100).trim().optional(),
  email: z.string().email().max(100).trim().toLowerCase().optional(),
  phone: z
    .string()
    .regex(REGEX_PATTERNS.PHONE, {
      message: "Please enter phone number in correct format eg: +1234567890",
    })
    .optional(),
});

const updateTeamMemberDetailsParamSchema = z.object({
  organizerId: z.string().uuid("Invalid organizer ID format"),
  memberId: z.string().uuid("Invalid member ID format"),
});

/**
 * Update team member personal details (name, email, phone)
 *
 * @route PATCH /organizer/:organizerId/team/members/:memberId/details
 * @access Requires TEAM_MANAGE permission
 */
export const updateTeamMemberDetailsHandler = factory.createHandlers(
  PermissionGuards.team.manage(),
  customZValidator("param", updateTeamMemberDetailsParamSchema),
  customZValidator("json", updateTeamMemberDetailsSchema),
  async (c) => {
    try {
      const { organizerId, memberId } = c.req.valid("param");
      const updateData = c.req.valid("json");

      // Validate that at least one field is being updated
      if (Object.keys(updateData).length === 0) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "At least one field must be provided for update",
            errors: {
              body: "At least one field must be provided for update",
            },
          }),
        });
      }

      // Verify the member exists and belongs to this organizer
      const existingMember = await TeamService.getByOrganizerIdAndMemberId(organizerId, memberId);

      if (!existingMember || !existingMember.isTeamMember) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "Team member not found",
            errors: {
              memberId: "Team member not found or not active",
            },
          }),
        });
      }

      // Update the member details
      const updatedMember = await TeamService.updateById(memberId, updateData);

      logger.audit(`Updated team member details ${memberId} for organizer ${organizerId}`, {
        module: "team",
        action: "handler:updateTeamMemberDetailsHandler",
        organizerId,
        memberId,
        updates: Object.keys(updateData),
      });

      return c.json(
        {
          message: "Team member details updated successfully",
          payload: {
            member: {
              id: updatedMember.id,
              firstName: updatedMember.firstName,
              lastName: updatedMember.lastName,
              email: updatedMember.email,
              phone: updatedMember.phone,
            },
          },
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }

      // Handle specific errors
      if (error instanceof z.ZodError) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Validation error",
            errors: error.issues,
          }),
        });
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
      }

      logger.error("Error in updateTeamMemberDetailsHandler", {
        module: "team",
        action: "handler:updateTeamMemberDetailsHandler",
        organizerId: c.req.valid("param").organizerId,
        memberId: c.req.valid("param").memberId,
        error: error,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
