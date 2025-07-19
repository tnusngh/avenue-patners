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

const seedDefaultRolesSchema = z.object({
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

export const seedDefaultRolesHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  customZValidator("query", seedDefaultRolesSchema),
  async (c) => {
    try {
      const { organizerId } = c.req.valid("query");

      // Validate that default roles have valid permissions
      validateDefaultRoles();

      const seededRoles = [];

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
          logger.info(`Role "${roleData.name}" already exists for organizer`, {
            module: "organizer",
            organizerId,
            roleName: roleData.name,
            action: "handler:seedDefaultRolesHandler",
          });
          continue;
        }

        // Insert role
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

        logger.info(`Seeded role: ${roleData.name}`, {
          module: "organizer",
          organizerId,
          roleId: insertedRole.id,
          permissionsCount: insertedPermissions.length,
          action: "handler:seedDefaultRolesHandler",
        });
      }

      logger.info("Default roles seeding completed", {
        module: "organizer",
        organizerId,
        seededRolesCount: seededRoles.length,
        skippedRolesCount: defaultRoles.length - seededRoles.length,
        action: "handler:seedDefaultRolesHandler",
      });

      return c.json({
        message: "Default roles seeded successfully",
        seededRoles: seededRoles.map((sr) => ({
          id: sr.role.id,
          name: sr.role.name,
          description: sr.role.description,
          permissionsCount: sr.permissions.length,
        })),
        summary: {
          totalDefaultRoles: defaultRoles.length,
          seededCount: seededRoles.length,
          skippedCount: defaultRoles.length - seededRoles.length,
        },
      });
    } catch (err: any) {
      if (err instanceof z.ZodError) {
        logger.warn("Validation error in seed-default-roles", {
          module: "organizer",
          issues: err.issues,
          action: "handler:seedDefaultRolesHandler",
        });
        return c.json({ error: "Validation error", details: err.issues }, 400);
      }
      logger.error("Failed to seed default roles", {
        module: "organizer",
        error: err,
        action: "handler:seedDefaultRolesHandler",
      });
      return c.json({ error: "Internal server error" }, 500);
    }
  },
);
