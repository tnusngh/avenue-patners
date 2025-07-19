import { z } from "zod";
import { db } from "@/db/connection";
import {
  organizerRolesTable,
  organizerRolePermissionsTable,
} from "@/db/schema/organizer/organizer_roles.db";
import { permissionsTable } from "@/db/schema/common/permissions.db";
import { eq, inArray, and } from "drizzle-orm";
import logger from "@/lib/logger";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";
import factory from "@/lib/factory";
import { getUserMiddleware, customZValidator } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { PermissionKey } from "@/constants/permissions";

const updateRoleSchema = z.object({
  name: z.string().min(2).optional(),
  description: z.string().optional(),
  permissionKeys: z.array(z.nativeEnum(PermissionKey)),
});

export const updateRoleHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  customZValidator("json", updateRoleSchema),
  async (c) => {
    try {
      const roleId = c.req.param("roleId");
      if (!roleId) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Missing roleId in path",
            errors: { roleId: "Missing roleId in path" },
          }),
        });
      }
      const { name, description, permissionKeys } = c.req.valid("json");

      // Validate role exists and is active
      const [role] = await db
        .select()
        .from(organizerRolesTable)
        .where(and(eq(organizerRolesTable.id, roleId), eq(organizerRolesTable.state, "active")));
      if (!role) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "Role not found or deleted",
            errors: { roleId: "Role not found or deleted" },
          }),
        });
      }

      // Validate all permissionKeys exist
      const dbPermissions = await db
        .select({ key: permissionsTable.key })
        .from(permissionsTable)
        .where(inArray(permissionsTable.key, permissionKeys));
      const foundKeys = dbPermissions.map((p) => p.key);
      const missing = permissionKeys.filter((k) => !foundKeys.includes(k));
      if (missing.length > 0) {
        logger.warn("Invalid permission keys in update role", {
          module: "organizer",
          missing,
          action: "handler:updateRoleHandler",
        });
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Invalid permission keys",
            errors: { permissionKeys: missing },
          }),
        });
      }

      // Update role
      await db
        .update(organizerRolesTable)
        .set({
          ...(name && { name }),
          ...(description !== undefined && { description }),
          updatedAt: new Date(),
        })
        .where(eq(organizerRolesTable.id, roleId));

      // Soft-delete old permissions
      await db
        .update(organizerRolePermissionsTable)
        .set({ state: "deleted", createdAt: new Date() })
        .where(
          and(
            eq(organizerRolePermissionsTable.roleId, roleId),
            eq(organizerRolePermissionsTable.state, "active"),
          ),
        );

      // Insert new permissions
      const insertedPermissions = await db
        .insert(organizerRolePermissionsTable)
        .values(
          permissionKeys.map((permissionKey) => ({
            roleId,
            permissionKey,
          })),
        )
        .returning();

      // Fetch updated role
      const [updatedRole] = await db
        .select()
        .from(organizerRolesTable)
        .where(eq(organizerRolesTable.id, roleId));

      logger.info("Role updated", {
        module: "organizer",
        roleId,
        action: "handler:updateRoleHandler",
      });
      return c.json(
        {
          message: "Role updated successfully",
          payload: { role: updatedRole, permissions: insertedPermissions },
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (err: any) {
      if (err instanceof HTTPException) {
        throw err;
      }

      if (err instanceof z.ZodError) {
        logger.warn("Validation error in update-role", {
          module: "organizer",
          issues: err.issues,
          action: "handler:updateRoleHandler",
        });
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Validation error",
            errors: err.issues,
          }),
        });
      }

      logger.error("Failed to update role", {
        module: "organizer",
        error: err,
        action: "handler:updateRoleHandler",
      });
      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
