import { z } from "zod";
import { db } from "@/db/connection";
import { organizerMembersTable } from "@/db/schema/organizer/organizer_members.db";
import { organizerRolesTable } from "@/db/schema/organizer/organizer_roles.db";
import { eq, and, inArray, isNull } from "drizzle-orm";
import logger from "@/lib/logger";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";
import factory from "@/lib/factory";
import { getUserMiddleware } from "@/middlewares";

const updateTeamMemberSchema = z.object({
  organizerId: z.string().uuid("Invalid organizer ID format"),
  roleIds: z
    .array(z.string().uuid("Invalid role ID format"))
    .min(1, "At least one role is required"),
  eventId: z.string().uuid("Invalid event ID format").optional(),
});

export const updateTeamMemberHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  async (c) => {
    try {
      const userId = c.req.param("userId");
      const body = await c.req.json();
      const { organizerId, roleIds, eventId } = updateTeamMemberSchema.parse(body);

      if (!userId) {
        return c.json({ error: "User ID is required" }, 400);
      }

      // Check if roles exist and belong to the organizer
      const roles = await db.query.organizerRolesTable.findMany({
        where: and(
          inArray(organizerRolesTable.id, roleIds),
          eq(organizerRolesTable.organizerId, organizerId),
        ),
      });

      if (roles.length !== roleIds.length) {
        return c.json(
          { error: "One or more roles not found or do not belong to this organizer" },
          400,
        );
      }

      // Begin transaction to update team member roles
      const result = await db.transaction(async (tx) => {
        // First, deactivate all existing assignments for this user/organizer/event combination
        const whereConditions = [
          eq(organizerMembersTable.userId, userId),
          eq(organizerMembersTable.organizerId, organizerId),
          eq(organizerMembersTable.isActive, true),
        ];

        if (eventId) {
          whereConditions.push(eq(organizerMembersTable.eventId, eventId));
        } else {
          whereConditions.push(isNull(organizerMembersTable.eventId));
        }

        const deactivatedAssignments = await tx
          .update(organizerMembersTable)
          .set({ isActive: false, updatedAt: new Date() })
          .where(and(...whereConditions))
          .returning();

        // Then, create new assignments with the specified roles
        const newAssignments = roleIds.map((roleId) => ({
          userId,
          organizerId,
          roleId,
          eventId: eventId || null,
          isActive: true,
        }));

        const insertedAssignments = await tx
          .insert(organizerMembersTable)
          .values(newAssignments)
          .returning();

        return {
          deactivatedCount: deactivatedAssignments.length,
          newAssignments: insertedAssignments,
        };
      });

      logger.info("Team member updated successfully", {
        module: "organizer",
        action: "updateTeamMember",
        userId,
        organizerId,
        roleIds,
        eventId,
        deactivatedCount: result.deactivatedCount,
        newAssignmentsCount: result.newAssignments.length,
      });

      return c.json({
        message: "Team member roles updated successfully",
        deactivatedRoles: result.deactivatedCount,
        assignedRoles: result.newAssignments.length,
        assignments: result.newAssignments,
      });
    } catch (err: any) {
      if (err instanceof z.ZodError) {
        logger.warn("Validation error in update-team-member", {
          module: "organizer",
          issues: err.issues,
        });
        return c.json({ error: "Validation error", details: err.issues }, 400);
      }

      logger.error("Failed to update team member", {
        module: "organizer",
        error: err.message || err,
      });
      return c.json({ error: "Internal server error" }, 500);
    }
  },
);
