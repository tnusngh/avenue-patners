import { z } from "zod";
import { db } from "@/db/connection";
import { userTable } from "@/db/schema/user/users.db";
import { eq } from "drizzle-orm";
import logger from "@/lib/logger";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";
import factory from "@/lib/factory";
import { getUserMiddleware } from "@/middlewares";
import { customZValidator } from "@/middlewares";
import { TeamService } from "@/db/services/team.service";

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

      const userRoles = await TeamService.getUserRoles({
        userId,
        organizerId,
        eventId,
      });

      // Get user details
      const user = await db.query.userTable.findFirst({
        where: eq(userTable.id, userId),
        columns: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          phoneNumber: true,
        },
      });

      logger.info("User roles fetched", {
        module: "organizer",
        userId,
        organizerId,
        eventId,
        rolesCount: userRoles.length,
        action: "handler:getUserRolesHandler",
      });

      return c.json({
        user: user,
        roles: userRoles.map((ur) => ({
          ...ur.role,
          assignmentId: ur.id,
          assignedAt: ur.createdAt,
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
          action: "handler:getUserRolesHandler",
        });
        return c.json({ error: "Validation error", details: err.issues }, 400);
      }
      logger.error("Failed to fetch user roles", {
        module: "organizer",
        error: err,
        action: "handler:getUserRolesHandler",
      });
      return c.json({ error: "Internal server error" }, 500);
    }
  },
);
