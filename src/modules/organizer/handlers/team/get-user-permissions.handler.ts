import { z } from "zod";
import { db } from "@/db/connection";
import { organizerMembersTable } from "@/db/schema/organizer/organizer_members_events.db";
import {
  organizerRolesTable,
  organizerRolePermissionsTable,
} from "@/db/schema/organizer/organizer_roles.db";
import { eq, and, isNull } from "drizzle-orm";
import logger from "@/lib/logger";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";
import factory from "@/lib/factory";
import { getUserMiddleware } from "@/middlewares";
import { customZValidator } from "@/middlewares";

const getUserPermissionsSchema = z.object({
  userId: z.string().uuid(),
  organizerId: z.string().uuid(),
  eventId: z.string().uuid().optional(),
});

export const getUserPermissionsHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  customZValidator("query", getUserPermissionsSchema),
  async (c) => {
    try {
      const { userId, organizerId, eventId } = c.req.valid("query");

      // Build where clause for fetching user's role assignments
      const whereClauses = [
        eq(organizerMembersTable.userId, userId),
        eq(organizerMembersTable.organizerId, organizerId),
        eq(organizerRolesTable.state, "active"),
        eq(organizerRolePermissionsTable.state, "active"),
      ];

      if (eventId) {
        whereClauses.push(eq(organizerMembersTable.eventId, eventId));
      } else {
        whereClauses.push(isNull(organizerMembersTable.eventId));
      }

      // Fetch all permissions from all roles assigned to the user
      const userPermissions = await db
        .select({
          permissionKey: organizerRolePermissionsTable.permissionKey,
          roleName: organizerRolesTable.name,
          roleId: organizerRolesTable.id,
        })
        .from(organizerMembersTable)
        .innerJoin(organizerRolesTable, eq(organizerMembersTable.roleId, organizerRolesTable.id))
        .innerJoin(
          organizerRolePermissionsTable,
          eq(organizerRolesTable.id, organizerRolePermissionsTable.roleId),
        )
        .where(and(...whereClauses));

      // Deduplicate permissions and group by permission with roles that grant it
      const permissionMap = new Map<
        string,
        { permissionKey: string; grantedByRoles: Array<{ roleId: string; roleName: string }> }
      >();

      for (const row of userPermissions) {
        if (!permissionMap.has(row.permissionKey)) {
          permissionMap.set(row.permissionKey, {
            permissionKey: row.permissionKey,
            grantedByRoles: [],
          });
        }
        permissionMap.get(row.permissionKey)!.grantedByRoles.push({
          roleId: row.roleId,
          roleName: row.roleName,
        });
      }

      const effectivePermissions = Array.from(permissionMap.values());

      logger.info("User permissions fetched", {
        module: "organizer",
        userId,
        organizerId,
        eventId,
        permissionsCount: effectivePermissions.length,
        action: "handler:getUserPermissionsHandler",
      });

      return c.json({
        userId,
        scope: {
          organizerId,
          eventId: eventId || null,
        },
        effectivePermissions,
        summary: {
          totalUniquePermissions: effectivePermissions.length,
          totalRolePermissions: userPermissions.length,
        },
      });
    } catch (err: any) {
      if (err instanceof z.ZodError) {
        logger.warn("Validation error in get-user-permissions", {
          module: "organizer",
          issues: err.issues,
          action: "handler:getUserPermissionsHandler",
        });
        return c.json({ error: "Validation error", details: err.issues }, 400);
      }
      logger.error("Failed to fetch user permissions", {
        module: "organizer",
        error: err,
        action: "handler:getUserPermissionsHandler",
      });
      return c.json({ error: "Internal server error" }, 500);
    }
  },
);
