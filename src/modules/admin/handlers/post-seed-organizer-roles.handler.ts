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
      let totalPermissionsAdded = 0;
      let totalPermissionsRemoved = 0;
      let totalRolesUpdated = 0;

      // Process each organizer
      for (const organizer of organizers) {
        const organizerId = organizer.id;

        // Get existing roles for this organizer
        const existingRoles = await db
          .select({
            name: organizerRolesTable.name,
            id: organizerRolesTable.id,
            description: organizerRolesTable.description,
            isDefault: organizerRolesTable.isDefault,
            supportsEventLevel: organizerRolesTable.supportsEventLevel,
          })
          .from(organizerRolesTable)
          .where(eq(organizerRolesTable.organizerId, organizerId));

        const roleNameToData: Record<
          string,
          {
            id: string;
            description?: string | null;
            isDefault?: boolean | null;
            supportsEventLevel?: boolean;
          }
        > = {};
        existingRoles.forEach((role) => {
          roleNameToData[role.name] = {
            id: role.id,
            description: role.description,
            isDefault: role.isDefault,
            supportsEventLevel: role.supportsEventLevel || false,
          };
        });

        // Only insert roles that do not exist for this organizer
        const rolesToInsert = defaultRoles.filter((role) => !roleNameToData[role.name]);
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
                supportsEventLevel: role.supportsEventLevel,
              })),
            )
            .returning({ id: organizerRolesTable.id });

          // Add new roles to roleNameToData
          insertedRoles.forEach((insertedRole, idx) => {
            const roleData = rolesToInsert[idx];
            roleNameToData[roleData.name] = {
              id: insertedRole.id,
              description: roleData.description,
              isDefault: roleData.isDefault,
              supportsEventLevel: roleData.supportsEventLevel,
            };
          });

          totalRolesCreated += insertedRoles.length;
        }

        // Update existing roles with changed properties
        const rolesToUpdate = defaultRoles.filter((role) => {
          const existing = roleNameToData[role.name];
          if (!existing) return false;

          return (
            existing.description !== role.description ||
            existing.isDefault !== role.isDefault ||
            existing.supportsEventLevel !== role.supportsEventLevel
          );
        });

        for (const roleToUpdate of rolesToUpdate) {
          const existingData = roleNameToData[roleToUpdate.name];
          await db
            .update(organizerRolesTable)
            .set({
              description: roleToUpdate.description,
              isDefault: roleToUpdate.isDefault,
              supportsEventLevel: roleToUpdate.supportsEventLevel,
              updatedAt: new Date(),
            })
            .where(eq(organizerRolesTable.id, existingData.id));

          totalRolesUpdated++;
        }

        // Now sync permissions for all roles (existing + newly inserted)
        const allRoleNames = defaultRoles.map((r) => r.name);
        const allRoleIds = allRoleNames.map((name) => roleNameToData[name]?.id).filter(Boolean);

        // Get existing permissions for these roles with IDs
        let existingPermissions: { id: string; roleId: string; permissionKey: string }[] = [];
        if (allRoleIds.length > 0) {
          existingPermissions = await db
            .select({
              id: organizerRolePermissionsTable.id,
              roleId: organizerRolePermissionsTable.roleId,
              permissionKey: organizerRolePermissionsTable.permissionKey,
            })
            .from(organizerRolePermissionsTable)
            .where(inArray(organizerRolePermissionsTable.roleId, allRoleIds));
        }

        // Create a map of existing permissions by roleId
        const existingPermsByRole: Record<string, Set<string>> = {};
        const existingPermIdsByRoleAndKey: Record<string, string> = {};

        existingPermissions.forEach((p) => {
          if (!existingPermsByRole[p.roleId]) {
            existingPermsByRole[p.roleId] = new Set();
          }
          existingPermsByRole[p.roleId].add(p.permissionKey);
          existingPermIdsByRoleAndKey[`${p.roleId}:${p.permissionKey}`] = p.id;
        });

        // Find permissions to add and remove
        const permissionsToAdd: Array<{ roleId: string; permissionKey: any }> = [];
        const permissionIdsToRemove: string[] = [];

        for (const roleName of allRoleNames) {
          const roleData = roleNameToData[roleName];
          const roleDef = defaultRoles.find((r) => r.name === roleName);
          if (!roleData || !roleDef) continue;

          const roleId = roleData.id;
          const currentPerms = existingPermsByRole[roleId] || new Set();
          const defaultPerms = new Set(roleDef.permissions);

          // Permissions to add (in default but not in current)
          for (const permKey of roleDef.permissions) {
            if (!currentPerms.has(permKey as string)) {
              permissionsToAdd.push({ roleId, permissionKey: permKey });
            }
          }

          // Permissions to remove (in current but not in default)
          for (const permKey of currentPerms) {
            if (!defaultPerms.has(permKey as any)) {
              const permId = existingPermIdsByRoleAndKey[`${roleId}:${permKey}`];
              if (permId) {
                permissionIdsToRemove.push(permId);
              }
            }
          }
        }

        // Add missing permissions
        if (permissionsToAdd.length > 0) {
          await db.insert(organizerRolePermissionsTable).values(permissionsToAdd as any);
          totalPermissionsAdded += permissionsToAdd.length;
        }

        // Remove outdated permissions
        if (permissionIdsToRemove.length > 0) {
          await db
            .delete(organizerRolePermissionsTable)
            .where(inArray(organizerRolePermissionsTable.id, permissionIdsToRemove));
          totalPermissionsRemoved += permissionIdsToRemove.length;
        }
      }

      logger.info("Organizer roles seeded and synced successfully", {
        module: "admin",
        action: "seedOrganizerRoles",
        totalOrganizers: organizers.length,
        totalRolesCreated,
        totalRolesUpdated,
        totalPermissionsAdded,
        totalPermissionsRemoved,
      });

      return c.json(
        {
          message: "Organizer roles seeded and synced successfully",
          summary: {
            totalOrganizers: organizers.length,
            totalRolesCreated,
            totalRolesUpdated,
            totalPermissionsAdded,
            totalPermissionsRemoved,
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
