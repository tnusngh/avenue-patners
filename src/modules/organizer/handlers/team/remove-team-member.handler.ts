import { z } from "zod";
import { db } from "@/db/connection";
import { organizerMembersTable } from "@/db/schema/organizer/organizer_members.db";
import { organizerRolesTable } from "@/db/schema/organizer/organizer_roles.db";
import { eq, and, isNull } from "drizzle-orm";
import logger from "@/lib/logger";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";
import factory from "@/lib/factory";
import { getUserMiddleware } from "@/middlewares";
import { customZValidator } from "@/middlewares";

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
      const currentUser = c.get("user");

      // Prevent users from removing themselves to avoid deadlock
      if (currentUser?.id === userId) {
        logger.warn("User attempted to remove themselves", {
          module: "organizer",
          userId,
          organizerId,
          currentUserId: currentUser.id,
        });
        return c.json(
          {
            error: "You cannot remove yourself from the team",
            message: "Self-removal is not allowed to prevent access lockout",
          },
          400,
        );
      }

      // Check if removing this user would leave no administrators
      // Only check for organizer-level roles (eventId is null)
      if (!eventId) {
        const adminRoleQuery = await db
          .select({
            memberId: organizerMembersTable.id,
            roleName: organizerRolesTable.name,
            userId: organizerMembersTable.userId,
          })
          .from(organizerMembersTable)
          .innerJoin(organizerRolesTable, eq(organizerMembersTable.roleId, organizerRolesTable.id))
          .where(
            and(
              eq(organizerMembersTable.organizerId, organizerId),
              eq(organizerMembersTable.isActive, true),
              isNull(organizerMembersTable.eventId), // Only organizer-level roles
              eq(organizerRolesTable.name, "Administrator"),
              eq(organizerRolesTable.state, "active"),
            ),
          );

        const activeAdmins = adminRoleQuery.filter((admin) => admin.userId !== userId);

        if (adminRoleQuery.length > 0 && activeAdmins.length === 0) {
          logger.warn("Attempted to remove the last administrator", {
            module: "organizer",
            userId,
            organizerId,
            currentAdminCount: adminRoleQuery.length,
          });
          return c.json(
            {
              error: "Cannot remove the last administrator",
              message: "At least one administrator must remain to manage the organizer",
            },
            400,
          );
        }
      }

      // Build where clause to find active role assignments for the user
      const whereClauses = [
        eq(organizerMembersTable.userId, userId),
        eq(organizerMembersTable.organizerId, organizerId),
        eq(organizerMembersTable.isActive, true),
      ];

      let removedAssignments;
      if (eventId) {
        // Remove only the event-specific assignment
        whereClauses.push(eq(organizerMembersTable.eventId, eventId));
        removedAssignments = await db
          .update(organizerMembersTable)
          .set({
            isActive: false,
            updatedAt: new Date(),
          })
          .where(and(...whereClauses))
          .returning();
      } else {
        // Remove all assignments for this user and organizer (organizer-level and all events)
        removedAssignments = await db
          .update(organizerMembersTable)
          .set({
            isActive: false,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(organizerMembersTable.userId, userId),
              eq(organizerMembersTable.organizerId, organizerId),
              eq(organizerMembersTable.isActive, true),
            ),
          )
          .returning();
      }

      if (removedAssignments.length === 0) {
        logger.warn("No active team member assignments found to remove", {
          module: "organizer",
          userId,
          organizerId,
          eventId,
        });
        return c.json({ message: "No active team member assignments found" }, 404);
      }

      return c.json({
        message: "Team member removed successfully",
        removedAssignmentsCount: removedAssignments.length,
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
        return c.json({ error: "Validation error", details: err.issues }, 400);
      }
      logger.error("Failed to remove team member", { module: "organizer", error: err });
      return c.json({ error: "Internal server error" }, 500);
    }
  },
);
