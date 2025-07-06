import { z } from "zod";
import { db } from "@/db/connection";
import { organizerMembersTable } from "@/db/schema/organizer/organizer_members.db";
import { organizerRolesTable } from "@/db/schema/organizer/organizer_roles.db";
import { userTable } from "@/db/schema/user/users.db";
import { eq, and, isNull } from "drizzle-orm";
import logger from "@/lib/logger";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";
import factory from "@/lib/factory";
import { getUserMiddleware } from "@/middlewares";
import { customZValidator } from "@/middlewares";

const getUserRolesSchema = z.object({
  userId: z.string().uuid(),
  organizerId: z.string().uuid(),
  eventId: z.string().uuid().optional(),
});

export const getUserRolesHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  customZValidator("query", getUserRolesSchema),
  async (c) => {
    try {
      const { userId, organizerId, eventId } = c.req.valid("query");

      // Build where clause
      const whereClauses = [
        eq(organizerMembersTable.userId, userId),
        eq(organizerMembersTable.organizerId, organizerId),
        eq(organizerMembersTable.isActive, true),
        eq(organizerRolesTable.state, "active"),
      ];

      if (eventId) {
        whereClauses.push(eq(organizerMembersTable.eventId, eventId));
      } else {
        whereClauses.push(isNull(organizerMembersTable.eventId));
      }

      // Fetch user roles with assignments
      const userRoles = await db
        .select({
          assignment: organizerMembersTable,
          role: organizerRolesTable,
          user: {
            id: userTable.id,
            firstName: userTable.firstName,
            lastName: userTable.lastName,
            email: userTable.email,
            phoneNumber: userTable.phoneNumber,
          },
        })
        .from(organizerMembersTable)
        .innerJoin(organizerRolesTable, eq(organizerMembersTable.roleId, organizerRolesTable.id))
        .innerJoin(userTable, eq(organizerMembersTable.userId, userTable.id))
        .where(and(...whereClauses));

      logger.info("User roles fetched", {
        module: "organizer",
        userId,
        organizerId,
        eventId,
        rolesCount: userRoles.length,
      });

      return c.json({
        user: userRoles.length > 0 ? userRoles[0].user : null,
        roles: userRoles.map((ur) => ({
          ...ur.role,
          assignmentId: ur.assignment.id,
          assignedAt: ur.assignment.createdAt,
        })),
        scope: {
          organizerId,
          eventId: eventId || null,
        },
      });
    } catch (err: any) {
      if (err instanceof z.ZodError) {
        logger.warn("Validation error in get-user-roles", {
          module: "organizer",
          issues: err.issues,
        });
        return c.json({ error: "Validation error", details: err.issues }, 400);
      }
      logger.error("Failed to fetch user roles", { module: "organizer", error: err });
      return c.json({ error: "Internal server error" }, 500);
    }
  },
);
