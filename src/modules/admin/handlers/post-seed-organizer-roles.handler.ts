import factory from "@/lib/factory";
import { getUserMiddleware, enforceAuthMiddleware } from "@/middlewares";
import { enforceUserRoleMiddleware } from "@/middlewares/enforce-user-role.middleware";
import { UserRole } from "@/db/schema/user/users.db";
import StatusCodes from "@/config/status-codes";
import { HTTPException } from "hono/http-exception";
import { db } from "@/db/connection";
import { organizersTable } from "@/db/schema/organizer/organizers.db";
import {
  organizerRolesTable,
  organizerRolePermissionsTable,
} from "@/db/schema/organizer/organizer_roles.db";
import { defaultRoles } from "@/constants/default-roles";
import { eq, inArray } from "drizzle-orm";
import logger from "@/lib/logger";

export const postSeedOrganizerRolesHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceUserRoleMiddleware([UserRole.SUPER_ADMIN]),
  async (c) => {
    try {
      // Get all organizers
      const organizers = await db.select({ id: organizersTable.id }).from(organizersTable);

      if (organizers.length === 0) {
        return c.json(
          {
            message: "No organizers found to seed roles for",
          },
          StatusCodes.HTTP_200_OK,
        );
      }

      let totalRolesCreated = 0;
      let totalPermissionsCreated = 0;

      // Process each organizer
      for (const organizer of organizers) {
        const organizerId = organizer.id;

        // Get existing roles for this organizer
        const existingRoles = await db
          .select({ name: organizerRolesTable.name, id: organizerRolesTable.id })
          .from(organizerRolesTable)
          .where(eq(organizerRolesTable.organizerId, organizerId));

        const roleNameToId: Record<string, string> = {};
        existingRoles.forEach((role) => {
          roleNameToId[role.name] = role.id;
        });

        // Only insert roles that do not exist for this organizer
        const rolesToInsert = defaultRoles.filter((role) => !roleNameToId[role.name]);
        let insertedRoles: { id: string }[] = [];

        if (rolesToInsert.length > 0) {
          insertedRoles = await db
            .insert(organizerRolesTable)
            .values(
              rolesToInsert.map((role) => ({
                organizerId,
                name: role.name,
                description: role.description,
                isDefault: role.isDefault,
              })),
            )
            .returning({ id: organizerRolesTable.id });

          // Add new roles to roleNameToId
          insertedRoles.forEach((insertedRole, idx) => {
            roleNameToId[rolesToInsert[idx].name] = insertedRole.id;
          });

          totalRolesCreated += insertedRoles.length;
        }

        // Now, for all roles (existing + newly inserted), ensure permissions are seeded only if not already present
        // Get all role IDs for this organizer
        const allRoleNames = defaultRoles.map((r) => r.name);
        const allRoleIds = allRoleNames.map((name) => roleNameToId[name]).filter(Boolean);

        // Get existing permissions for these roles
        let existingPermissions: { roleId: string; permissionKey: string }[] = [];
        if (allRoleIds.length > 0) {
          existingPermissions = await db
            .select({
              roleId: organizerRolePermissionsTable.roleId,
              permissionKey: organizerRolePermissionsTable.permissionKey,
            })
            .from(organizerRolePermissionsTable)
            .where(inArray(organizerRolePermissionsTable.roleId, allRoleIds));
        }

        const existingPermSet = new Set(
          existingPermissions.map((p) => `${p.roleId}:${p.permissionKey}`),
        );

        const allPermissions = allRoleNames.flatMap((roleName) => {
          const roleId = roleNameToId[roleName];
          const roleDef = defaultRoles.find((r) => r.name === roleName);
          if (!roleId || !roleDef) return [];
          return roleDef.permissions
            .filter((permissionKey) => !existingPermSet.has(`${roleId}:${permissionKey}`))
            .map((permissionKey) => ({ roleId, permissionKey }));
        });

        if (allPermissions.length > 0) {
          await db.insert(organizerRolePermissionsTable).values(allPermissions);
          totalPermissionsCreated += allPermissions.length;
        }
      }

      logger.info("Organizer roles seeded successfully", {
        module: "admin",
        action: "seedOrganizerRoles",
        totalOrganizers: organizers.length,
        totalRolesCreated,
        totalPermissionsCreated,
      });

      return c.json(
        {
          message: "Organizer roles seeded successfully",
          summary: {
            totalOrganizers: organizers.length,
            totalRolesCreated,
            totalPermissionsCreated,
          },
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (err) {
      logger.error("Failed to seed organizer roles", {
        module: "admin",
        action: "seedOrganizerRoles",
        error: err,
      });

      if (err instanceof HTTPException) throw err;
      return c.json(
        {
          error: (err as Error)?.message || "Failed to seed organizer roles",
        },
        StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR,
      );
    }
  },
);
