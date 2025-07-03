import { z } from "zod";
import { db } from "@/db/connection";
import { eventMembersTable } from "@/db/schema/event/event_members.db";
import { organizerRolesTable } from "@/db/schema/event/event_roles.db";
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
        eq(eventMembersTable.userId, userId),
        eq(eventMembersTable.organizerId, organizerId),
        eq(eventMembersTable.isActive, true),
        eq(organizerRolesTable.state, "active"),
      ];

      if (eventId) {
        whereClauses.push(eq(eventMembersTable.eventId, eventId));
      } else {
        whereClauses.push(isNull(eventMembersTable.eventId));
      }

      // Fetch user roles with assignments
      const userRoles = await db
        .select({
          assignment: eventMembersTable,
          role: organizerRolesTable,
          user: {
            id: userTable.id,
            firstName: userTable.firstName,
            lastName: userTable.lastName,
            email: userTable.email,
            phoneNumber: userTable.phoneNumber,
          },
        })
        .from(eventMembersTable)
        .innerJoin(organizerRolesTable, eq(eventMembersTable.roleId, organizerRolesTable.id))
        .innerJoin(userTable, eq(eventMembersTable.userId, userTable.id))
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
