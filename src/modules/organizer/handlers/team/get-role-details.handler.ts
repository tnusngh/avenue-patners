import { db } from "@/db/connection";
import {
  organizerRolesTable,
  organizerRolePermissionsTable,
} from "@/db/schema/organizer/organizer_roles.db";
import { eq, and } from "drizzle-orm";
import logger from "@/lib/logger";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";
import factory from "@/lib/factory";
import { getUserMiddleware } from "@/middlewares";

export const getRoleDetailsHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  async (c) => {
    try {
      const roleId = c.req.param("roleId");
      if (!roleId) {
        return c.json({ error: "Missing roleId in path" }, 400);
      }
      // Fetch role (must be active)
      const [role] = await db
        .select()
        .from(organizerRolesTable)
        .where(and(eq(organizerRolesTable.id, roleId), eq(organizerRolesTable.state, "active")));
      if (!role) {
        return c.json({ error: "Role not found or deleted" }, 404);
      }
      // Fetch active permissions for the role
      const permissions = await db
        .select()
        .from(organizerRolePermissionsTable)
        .where(
          and(
            eq(organizerRolePermissionsTable.roleId, roleId),
            eq(organizerRolePermissionsTable.state, "active"),
          ),
        );
      return c.json({ role, permissions });
    } catch (err) {
      logger.error("Failed to fetch role details", {
        module: "organizer",
        error: err,
        action: "handler:getRoleDetailsHandler",
      });
      return c.json({ error: "Internal server error" }, 500);
    }
  },
);
