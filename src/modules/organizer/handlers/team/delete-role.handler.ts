import { db } from "@/db/connection";
import { eventRolesTable, eventRolePermissionsTable } from "@/db/schema/event/event_roles.db";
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
      const [role] = await db.select().from(eventRolesTable).where(eq(eventRolesTable.id, roleId));
      if (!role) {
        return c.json({ error: "Role not found" }, 404);
      }
      // Delete permissions for the role
      await db
        .delete(eventRolePermissionsTable)
        .where(eq(eventRolePermissionsTable.roleId, roleId));
      // Delete the role
      await db.delete(eventRolesTable).where(eq(eventRolesTable.id, roleId));
      logger.info("Role deleted", { module: "organizer", roleId });
      return c.json({ message: "Role deleted" });
    } catch (err) {
      logger.error("Failed to delete role", { module: "organizer", error: err });
      return c.json({ error: "Internal server error" }, 500);
    }
  },
);
