import { db } from "@/db/connection";
import {
  organizerRolesTable,
  organizerRolePermissionsTable,
} from "@/db/schema/organizer/organizer_roles.db";
import { organizerMembersTable } from "@/db/schema/organizer/organizer_members.db";
import { eq, and } from "drizzle-orm";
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
      const [role] = await db
        .select()
        .from(organizerRolesTable)
        .where(eq(organizerRolesTable.id, roleId));
      if (!role) {
        return c.json({ error: "Role not found" }, 404);
      }
      // If role is Administrator, prevent self-removal
      if (role.name === "Administrator" && role.state === "active") {
        const currentUser = c.get("user");
        // Use drizzle query to check if the current user is assigned this admin role (organizer-level, isActive)
        const assignment = await db.query.organizerMembersTable.findFirst({
          where: and(
            eq(organizerMembersTable.roleId, roleId),
            eq(organizerMembersTable.userId, currentUser.id),
            eq(organizerMembersTable.isTeamMember, true),
            eq(organizerMembersTable.isActive, true),
          ),
        });
        if (assignment) {
          return c.json(
            {
              error:
                "You cannot delete the Administrator role assigned to yourself. This prevents accidental lockout.",
            },
            400,
          );
        }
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
      logger.info("Role and permissions soft-deleted", {
        module: "organizer",
        roleId,
        action: "handler:deleteRoleHandler",
      });
      return c.json({ message: "Role deleted (soft)" });
    } catch (err) {
      logger.error("Failed to delete role", {
        module: "organizer",
        error: err,
        action: "handler:deleteRoleHandler",
      });
      return c.json({ error: "Internal server error" }, 500);
    }
  },
);
