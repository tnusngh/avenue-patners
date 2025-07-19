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
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { PermissionKey } from "@/constants/permissions";

const createRoleSchema = z.object({
  organizerId: z.string().uuid(),
  name: z.string().min(2),
  description: z.string().optional(),
  permissionKeys: z.array(z.nativeEnum(PermissionKey)),
  isDefault: z.boolean().optional(),
});

export const createRoleHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  customZValidator("json", createRoleSchema),
  PermissionGuards.team.manage({
    getOrganizerId: async (c) => {
      const body = await c.req.json();
      return body.organizerId;
    },
  }),
  async (c) => {
    try {
      const { organizerId, name, description, permissionKeys, isDefault } = c.req.valid("json");

      // Validate all permissionKeys exist
      const dbPermissions = await db
        .select({ key: permissionsTable.key })
        .from(permissionsTable)
        .where(inArray(permissionsTable.key, permissionKeys));
      const foundKeys = dbPermissions.map((p) => p.key);
      const missing = permissionKeys.filter((k) => !foundKeys.includes(k));
      if (missing.length > 0) {
        logger.warn("Invalid permission keys in create role", {
          module: "organizer",
          missing,
          action: "handler:createRoleHandler",
        });
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Invalid permission keys",
            errors: { permissionKeys: missing },
          }),
        });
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
        throw new HTTPException(StatusCodes.HTTP_409_CONFLICT, {
          res: c.json({
            message: "Role with this name already exists for this organizer",
            errors: { name: "Role with this name already exists for this organizer" },
          }),
        });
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

      logger.info("Role created", {
        module: "organizer",
        roleId: role.id,
        action: "handler:createRoleHandler",
      });
      return c.json(
        {
          message: "Role created successfully",
          payload: { role, permissions: insertedPermissions },
        },
        StatusCodes.HTTP_201_CREATED,
      );
    } catch (err: any) {
      if (err instanceof HTTPException) {
        throw err;
      }

      if (err instanceof z.ZodError) {
        logger.warn("Validation error in create-role", {
          module: "organizer",
          issues: err.issues,
          action: "handler:createRoleHandler",
        });
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Validation error",
            errors: err.issues,
          }),
        });
      }

      logger.error("Failed to create role", {
        module: "organizer",
        error: err,
        action: "handler:createRoleHandler",
      });
      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
