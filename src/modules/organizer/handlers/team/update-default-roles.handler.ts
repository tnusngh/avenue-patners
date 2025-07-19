import { z } from "zod";
import { db } from "@/db/connection";
import {
  organizerRolesTable,
  organizerRolePermissionsTable,
} from "@/db/schema/organizer/organizer_roles.db";
import { defaultRoles } from "@/constants/default-roles";
import { permissions } from "@/constants/permissions";
import { eq, and } from "drizzle-orm";
import logger from "@/lib/logger";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";
import factory from "@/lib/factory";
import { getUserMiddleware } from "@/middlewares";
import { customZValidator } from "@/middlewares";

const updateDefaultRolesSchema = z.object({
  organizerId: z.string().uuid(),
});

const validPermissionKeys = new Set(permissions.map((p) => p.key));

/**
 * Validates that all permission keys in default roles exist in the permissions constants
 */
function validateDefaultRoles() {
  for (const role of defaultRoles) {
    for (const perm of role.permissions) {
      if (!validPermissionKeys.has(perm)) {
        throw new Error(
          `Permission key "${perm}" in role "${role.name}" does not exist in permissions.ts`,
        );
      }
    }
  }
}

export const updateDefaultRolesHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  customZValidator("param", updateDefaultRolesSchema),
  async (c) => {
    try {
      const { organizerId } = c.req.valid("param");

      // Validate that default roles have valid permissions
      validateDefaultRoles();

      const seededRoles = [];
      const updatedRoles = [];

      for (const roleData of defaultRoles) {
        // Check if role already exists for this organizer
        const existingRole = await db
          .select()
          .from(organizerRolesTable)
          .where(
            and(
              eq(organizerRolesTable.organizerId, organizerId),
              eq(organizerRolesTable.name, roleData.name),
              eq(organizerRolesTable.state, "active"),
            ),
          );

        if (existingRole.length > 0) {
          // Role exists, check for missing permissions
          const roleId = existingRole[0].id;

          // Get existing permissions for this role
          const existingPermissions = await db
            .select({
              permissionKey: organizerRolePermissionsTable.permissionKey,
            })
            .from(organizerRolePermissionsTable)
            .where(eq(organizerRolePermissionsTable.roleId, roleId));

          const existingPermissionKeys = new Set(existingPermissions.map((p) => p.permissionKey));

          // Find missing permissions
          const missingPermissions = roleData.permissions.filter(
            (permKey) => !existingPermissionKeys.has(permKey),
          );

          if (missingPermissions.length > 0) {
            // Insert missing permissions
            const insertedPermissions = await db
              .insert(organizerRolePermissionsTable)
              .values(
                missingPermissions.map((permissionKey) => ({
                  roleId,
                  permissionKey,
                })),
              )
              .returning();

            updatedRoles.push({
              role: existingRole[0],
              addedPermissions: insertedPermissions,
            });

            logger.info(`Updated role: ${roleData.name} with missing permissions`, {
              module: "organizer",
              organizerId,
              roleId,
              addedPermissionsCount: insertedPermissions.length,
              missingPermissions,
              action: "handler:updateDefaultRolesHandler",
            });
          } else {
            logger.info(`Role "${roleData.name}" already has all required permissions`, {
              module: "organizer",
              organizerId,
              roleName: roleData.name,
              action: "handler:updateDefaultRolesHandler",
            });
          }
        } else {
          // Role doesn't exist, create it
          const [insertedRole] = await db
            .insert(organizerRolesTable)
            .values({
              organizerId,
              name: roleData.name,
              description: roleData.description,
              isDefault: roleData.isDefault,
            })
            .returning();

          // Insert permissions for the role
          const insertedPermissions = await db
            .insert(organizerRolePermissionsTable)
            .values(
              roleData.permissions.map((permissionKey) => ({
                roleId: insertedRole.id,
                permissionKey,
              })),
            )
            .returning();

          seededRoles.push({
            role: insertedRole,
            permissions: insertedPermissions,
          });

          logger.info(`Seeded new role: ${roleData.name}`, {
            module: "organizer",
            organizerId,
            roleId: insertedRole.id,
            permissionsCount: insertedPermissions.length,
            action: "handler:updateDefaultRolesHandler",
          });
        }
      }

      logger.info("Default roles update completed", {
        module: "organizer",
        organizerId,
        seededRolesCount: seededRoles.length,
        updatedRolesCount: updatedRoles.length,
        totalDefaultRoles: defaultRoles.length,
        action: "handler:updateDefaultRolesHandler",
      });

      return c.json({
        message: "Default roles updated successfully",
        seededRoles: seededRoles.map((sr) => ({
          id: sr.role.id,
          name: sr.role.name,
          description: sr.role.description,
          permissionsCount: sr.permissions.length,
        })),
        updatedRoles: updatedRoles.map((ur) => ({
          id: ur.role.id,
          name: ur.role.name,
          description: ur.role.description,
          addedPermissionsCount: ur.addedPermissions.length,
        })),
        summary: {
          totalDefaultRoles: defaultRoles.length,
          seededCount: seededRoles.length,
          updatedCount: updatedRoles.length,
          noChangeCount: defaultRoles.length - seededRoles.length - updatedRoles.length,
        },
      });
    } catch (err: any) {
      if (err instanceof z.ZodError) {
        logger.warn("Validation error in update-default-roles", {
          module: "organizer",
          issues: err.issues,
          action: "handler:updateDefaultRolesHandler",
        });
        return c.json({ error: "Validation error", details: err.issues }, 400);
      }
      logger.error("Failed to update default roles", {
        module: "organizer",
        error: err,
        action: "handler:updateDefaultRolesHandler",
      });
      return c.json({ error: "Internal server error" }, 500);
    }
  },
);
