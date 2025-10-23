import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import { TeamService } from "@/db/services/team.service";
import { db } from "@/db/connection";

const eventAssignmentSchema = z.object({
  eventId: z.string().uuid("Invalid event ID format"),
  roleIds: z
    .array(z.string().uuid("Invalid role ID format"))
    .min(1, "At least one role is required"),
});

const assignRolesSchema = z
  .object({
    memberId: z.string().uuid("Invalid member ID format"),
    roleIds: z.array(z.string().uuid("Invalid role ID format")).optional(),
    eventAssignments: z.array(eventAssignmentSchema).optional(),
  })
  .refine((data) => data.roleIds?.length || data.eventAssignments?.length, {
    message: "Either roleIds or eventAssignments must be provided",
  });

const assignRolesParamSchema = z.object({
  organizerId: z.string().uuid("Invalid organizer ID format"),
});

export const assignRolesHandler = factory.createHandlers(
  PermissionGuards.team.manage(),
  customZValidator("param", assignRolesParamSchema),
  customZValidator("json", assignRolesSchema),
  async (c) => {
    try {
      const { organizerId } = c.req.valid("param");
      const { memberId, roleIds, eventAssignments } = c.req.valid("json");

      // Use database transaction to ensure all assignments succeed or fail together
      const result = await db.transaction(async (tx) => {
        const allResults = [];
        let totalAssignedRoles = 0;
        let memberInfo = null;

        // Handle organizer-level role assignments
        if (roleIds && roleIds.length > 0) {
          const organizerResult = await TeamService.assignOrganizerLevelRoles(
            {
              memberId,
              organizerId,
              roleIds,
            },
            { tx },
          );

          allResults.push({
            type: "organizer",
            assignedRoles: organizerResult.assignedRoles,
            member: organizerResult.member,
          });

          totalAssignedRoles += organizerResult.assignedRoles;
          memberInfo = organizerResult.member;
        }

        // Handle event-specific role assignments
        if (eventAssignments && eventAssignments.length > 0) {
          const eventPromises = eventAssignments.map(async (assignment) => {
            const { eventId, roleIds: eventRoleIds } = assignment;

            const result = await TeamService.assignRolesToMember(
              {
                memberId,
                organizerId,
                eventId,
                roleIds: eventRoleIds,
              },
              { tx },
            );

            return {
              type: "event",
              eventId,
              assignedRoles: result.assignedRoles,
              eventAssignments: result.eventAssignments,
              member: result.member,
            };
          });

          const eventResults = await Promise.all(eventPromises);
          allResults.push(...eventResults);

          totalAssignedRoles += eventResults.reduce((sum, result) => sum + result.assignedRoles, 0);

          if (!memberInfo) {
            memberInfo = eventResults[0]?.member || null;
          }
        }

        return {
          totalAssignedRoles,
          member: memberInfo,
          results: allResults,
        };
      });

      return c.json(
        {
          message: "Roles assigned successfully",
          totalAssignedRoles: result.totalAssignedRoles,
          member: result.member,
          results: result.results,
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (err: any) {
      if (err.message === "Member not found") {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "Member not found" }),
        });
      }

      if (err.message === "One or more roles not found or do not belong to this organizer") {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "One or more roles not found or do not belong to this organizer",
          }),
        });
      }

      if (err.message === "Event not found or does not belong to this organizer") {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Event not found or does not belong to this organizer",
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
