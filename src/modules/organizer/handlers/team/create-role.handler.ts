import { z } from "zod";
import { db } from "@/db/connection";
import {
  organizerRolesTable,
  organizerRolePermissionsTable,
} from "@/db/schema/organizer/organizer_roles.db";
import { permissionsTable } from "@/db/schema/common/permissions.db";
import { inArray, and, eq } from "drizzle-orm";
import logger from "@/lib/logger";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";
import factory from "@/lib/factory";
import { customZValidator, getUserMiddleware } from "@/middlewares";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";

const createRoleSchema = z.object({
  organizerId: z.string().uuid(),
  name: z.string().min(2),
  description: z.string().optional(),
  permissionKeys: z.array(z.string().min(1)),
  isDefault: z.boolean().optional(),
});

export const createRoleHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  customZValidator(
    "json",
    z.object({
      organizerId: z.string().uuid(),
      name: z.string().min(2),
      description: z.string().optional(),
      permissionKeys: z.array(z.string().min(1)),
      isDefault: z.boolean().optional(),
    }),
  ),
  PermissionGuards.team.manage({
    getOrganizerId: (c: any) => c.req.valid("json").organizerId || c.req.query("organizerId"),
  }),
  async (c) => {
    try {
      const body = await c.req.json();
      const { organizerId, name, description, permissionKeys, isDefault } =
        createRoleSchema.parse(body);

      // Validate all permissionKeys exist
      const dbPermissions = await db
        .select({ key: permissionsTable.key })
        .from(permissionsTable)
        .where(inArray(permissionsTable.key, permissionKeys));
      const foundKeys = dbPermissions.map((p) => p.key);
      const missing = permissionKeys.filter((k) => !foundKeys.includes(k));
      if (missing.length > 0) {
        logger.warn("Invalid permission keys in create role", { module: "organizer", missing });
        return c.json({ error: "Invalid permission keys", missing }, 400);
      }

      // Prevent duplicate active role name for organizer
      const existingRole = await db
        .select()
        .from(organizerRolesTable)
        .where(
          and(
            eq(organizerRolesTable.organizerId, organizerId),
            eq(organizerRolesTable.name, name),
            eq(organizerRolesTable.state, "active"),
          ),
        );
      if (existingRole.length > 0) {
        return c.json({ error: "Role with this name already exists for this organizer" }, 400);
      }

      // Insert role
      const [role] = await db
        .insert(organizerRolesTable)
        .values({
          organizerId,
          name,
          description: description || null,
          isDefault: isDefault ?? false,
        })
        .returning();

      // Insert permissions
      const insertedPermissions = await db
        .insert(organizerRolePermissionsTable)
        .values(
          permissionKeys.map((permissionKey) => ({
            roleId: role.id,
            permissionKey,
          })),
        )
        .returning();

      logger.info("Role created", { module: "organizer", roleId: role.id });
      return c.json({ role, permissions: insertedPermissions });
    } catch (err: any) {
      if (err instanceof z.ZodError) {
        logger.warn("Validation error in create-role", {
          module: "organizer",
          issues: err.issues,
        });
        return c.json({ error: "Validation error", details: err.issues }, 400);
      }
      logger.error("Failed to create role", { module: "organizer", error: err });
      return c.json({ error: "Internal server error" }, 500);
    }
  },
);
