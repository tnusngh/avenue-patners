import { z } from "zod";
import { db } from "@/db/connection";
import { eventRolesTable, eventRolePermissionsTable } from "@/db/schema/event/event_roles.db";
import { permissionsTable } from "@/db/schema/common/permissions.db";
import { eq, inArray } from "drizzle-orm";
import logger from "@/lib/logger";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";
import factory from "@/lib/factory";
import { getUserMiddleware } from "@/middlewares";

const updateRoleSchema = z.object({
  name: z.string().min(2).optional(),
  description: z.string().optional(),
  permissionKeys: z.array(z.string().min(1)),
});

export const updateRoleHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  async (c) => {
    try {
      const roleId = c.req.param("roleId");
      if (!roleId) {
        return c.json({ error: "Missing roleId in path" }, 400);
      }
      const body = await c.req.json();
      const { name, description, permissionKeys } = updateRoleSchema.parse(body);

      // Validate role exists
      const [role] = await db.select().from(eventRolesTable).where(eq(eventRolesTable.id, roleId));
      if (!role) {
        return c.json({ error: "Role not found" }, 404);
      }

      // Validate all permissionKeys exist
      const dbPermissions = await db
        .select({ key: permissionsTable.key })
        .from(permissionsTable)
        .where(inArray(permissionsTable.key, permissionKeys));
      const foundKeys = dbPermissions.map((p) => p.key);
      const missing = permissionKeys.filter((k) => !foundKeys.includes(k));
      if (missing.length > 0) {
        logger.warn("Invalid permission keys in update role", { module: "organizer", missing });
        return c.json({ error: "Invalid permission keys", missing }, 400);
      }

      // Update role
      await db
        .update(eventRolesTable)
        .set({
          ...(name && { name }),
          ...(description !== undefined && { description }),
          updatedAt: new Date(),
        })
        .where(eq(eventRolesTable.id, roleId));

      // Delete old permissions
      await db
        .delete(eventRolePermissionsTable)
        .where(eq(eventRolePermissionsTable.roleId, roleId));

      // Insert new permissions
      const insertedPermissions = await db
        .insert(eventRolePermissionsTable)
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
        .from(eventRolesTable)
        .where(eq(eventRolesTable.id, roleId));

      logger.info("Role updated", { module: "organizer", roleId });
      return c.json({ role: updatedRole, permissions: insertedPermissions });
    } catch (err: any) {
      if (err instanceof z.ZodError) {
        logger.warn("Validation error in update-role", {
          module: "organizer",
          issues: err.issues,
        });
        return c.json({ error: "Validation error", details: err.issues }, 400);
      }
      logger.error("Failed to update role", { module: "organizer", error: err });
      return c.json({ error: "Internal server error" }, 500);
    }
  },
);
