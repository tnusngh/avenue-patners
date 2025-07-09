import factory from "@/lib/factory";
import { getUserMiddleware, enforceAuthMiddleware } from "@/middlewares";
import { enforceUserRoleMiddleware } from "@/middlewares/enforce-user-role.middleware";
import { UserRole } from "@/db/schema/user/users.db";
import StatusCodes from "@/config/status-codes";
import { HTTPException } from "hono/http-exception";
import { db } from "@/db/connection";
import { permissionsTable } from "@/db/schema/common/permissions.db";
import { permissions } from "@/constants/permissions";
import { defaultRoles } from "@/constants/default-roles";

export const postSeedPermissionsHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceUserRoleMiddleware([UserRole.SUPER_ADMIN]),
  async (c) => {
    try {
      // Seed permissions logic (from script)
      const existing = await db.select().from(permissionsTable);
      const existingKeys = new Set(existing.map((p) => p.key));
      const toInsert = permissions.filter((perm) => !existingKeys.has(perm.key));
      if (toInsert.length > 0) {
        await db.insert(permissionsTable).values(toInsert);
      }
      // Validate defaultRoles permissions
      const validPermissionKeys = new Set(permissions.map((p) => p.key));
      for (const role of defaultRoles) {
        for (const perm of role.permissions) {
          if (!validPermissionKeys.has(perm)) {
            throw new Error(
              `Permission key "${perm}" in role "${role.name}" does not exist in permissions.ts`,
            );
          }
        }
      }
      return c.json({
        message: `Permissions seeded. Inserted: ${toInsert.length}`,
      }, StatusCodes.HTTP_200_OK);
    } catch (err) {
      if (err instanceof HTTPException) throw err;
      return c.json({ error: (err as Error)?.message || "Failed to seed permissions" }, StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR);
    }
  }
);
