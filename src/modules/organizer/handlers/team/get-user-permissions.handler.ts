import { z } from "zod";
import logger from "@/lib/logger";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";
import factory from "@/lib/factory";
import { getUserMiddleware } from "@/middlewares";
import { customZValidator } from "@/middlewares";
import { RBACService } from "@/db/services/rbac.service";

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

      // Get user's effective permissions using the RBAC service
      const permissions = await RBACService.getUserEffectivePermissions({
        userId,
        organizerId,
        eventId: eventId || undefined,
      });

      // Get user's roles for additional context
      const roles = await RBACService.getUserRoles({
        userId,
        organizerId,
        eventId: eventId || undefined,
      });

      // Format permissions for response
      const effectivePermissions = permissions.map((permissionKey) => ({
        permissionKey,
        grantedByRoles: roles
          .filter(
            (role) =>
              role.role &&
              role.role.permissions?.some(
                (perm: any) => perm.permissionKey === permissionKey && perm.state === "active",
              ),
          )
          .map((role) => ({
            roleId: role.role.id,
            roleName: role.role.name,
          })),
      }));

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
          totalRoles: roles.length,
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
