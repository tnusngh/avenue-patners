import { db } from "@/db/connection";
import { organizerRolesTable, organizerRolePermissionsTable } from "@/db/schema/organizer/organizer_roles.db";
import { eq } from "drizzle-orm";
import logger from "@/lib/logger";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";
import factory from "@/lib/factory";
import { getUserMiddleware } from "@/middlewares";

export const deleteRoleHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  async (c) => {
    try {
      const roleId = c.req.param("roleId");
      if (!roleId) {
        return c.json({ error: "Missing roleId in path" }, 400);
      }
      // Check if role exists
      const [role] = await db.select().from(organizerRolesTable).where(eq(organizerRolesTable.id, roleId));
      if (!role) {
        return c.json({ error: "Role not found" }, 404);
      }
      // Soft delete all permissions for the role
      await db
        .update(organizerRolePermissionsTable)
        .set({ state: "deleted", createdAt: new Date() })
        .where(eq(organizerRolePermissionsTable.roleId, roleId));
      // Soft delete the role
      await db
        .update(organizerRolesTable)
        .set({ state: "deleted", updatedAt: new Date() })
        .where(eq(organizerRolesTable.id, roleId));
      logger.info("Role and permissions soft-deleted", { module: "organizer", roleId });
      return c.json({ message: "Role deleted (soft)" });
    } catch (err) {
      logger.error("Failed to delete role", { module: "organizer", error: err });
      return c.json({ error: "Internal server error" }, 500);
    }
  },
);
