import { z } from "zod";
import { db } from "@/db/connection";
import { organizerMembersTable } from "@/db/schema/organizer/organizer_members.db";
import { organizerRolesTable } from "@/db/schema/organizer/organizer_roles.db";
import { userTable } from "@/db/schema/user/users.db";
import { eq, and, inArray, isNull } from "drizzle-orm";
import logger from "@/lib/logger";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";
import factory from "@/lib/factory";
import { getUserMiddleware } from "@/middlewares";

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

      // Check if user exists
      const user = await db.query.userTable.findFirst({
        where: eq(userTable.id, userId),
        columns: { id: true, firstName: true, lastName: true, email: true },
      });

      if (!user) {
        return c.json({ error: "User not found" }, 404);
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

      // Check for existing assignments to avoid duplicates
      const whereConditions = [
        eq(organizerMembersTable.userId, userId),
        eq(organizerMembersTable.organizerId, organizerId),
        inArray(organizerMembersTable.roleId, roleIds),
        eq(organizerMembersTable.isActive, true),
      ];

      if (eventId) {
        whereConditions.push(eq(organizerMembersTable.eventId, eventId));
      } else {
        whereConditions.push(isNull(organizerMembersTable.eventId));
      }

      const existingAssignments = await db.query.organizerMembersTable.findMany({
        where: and(...whereConditions),
      });

      const existingRoleIds = existingAssignments.map((assignment) => assignment.roleId);
      const newRoleIds = roleIds.filter((roleId) => !existingRoleIds.includes(roleId));

      if (newRoleIds.length === 0) {
        return c.json(
          {
            message: "User is already assigned to all specified roles",
            existingAssignments: existingAssignments.length,
          },
          400,
        );
      }

      // Create new team member assignments
      const newAssignments = newRoleIds.map((roleId) => ({
        userId,
        organizerId,
        roleId,
        eventId: eventId || null,
        isActive: true,
      }));

      const insertedAssignments = await db
        .insert(organizerMembersTable)
        .values(newAssignments)
        .returning();

      logger.info("Team member added successfully", {
        module: "organizer",
        action: "addTeamMember",
        userId,
        organizerId,
        roleIds: newRoleIds,
        eventId,
        assignedCount: insertedAssignments.length,
      });

      return c.json(
        {
          message: "Team member added successfully",
          user: {
            id: user.id,
            firstName: user.firstName,
            lastName: user.lastName,
            email: user.email,
          },
          assignedRoles: newRoleIds.length,
          skippedRoles: existingRoleIds.length,
          assignments: insertedAssignments,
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

      logger.error("Failed to add team member", {
        module: "organizer",
        error: err.message || err,
      });
      return c.json({ error: "Internal server error" }, 500);
    }
  },
);
