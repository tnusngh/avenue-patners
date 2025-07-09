import { db } from "@/db/connection";
import {
  organizerRolesTable,
  organizerRolePermissionsTable,
} from "@/db/schema/organizer/organizer_roles.db";
import { defaultRoles } from "@/constants/default-roles";
import { permissions } from "@/constants/permissions";
import { eq, and } from "drizzle-orm";

const validPermissionKeys = new Set(permissions.map((p) => p.key));

function validateRoles() {
  for (const role of defaultRoles) {
    for (const perm of role.permissions) {
      if (!validPermissionKeys.has(perm)) {
        throw new Error(
          `Permission key "${perm}" in role "${role.name}" does not exist in permissions.ts`,
        );
      }
    }
  }
}

async function seedDefaultRoles(organizerId: string) {
  validateRoles();

  for (const role of defaultRoles) {
    // Check if role already exists for this organizer
    const existingRole = await db
      .select()
      .from(organizerRolesTable)
      .where(
        and(
          eq(organizerRolesTable.organizerId, organizerId),
          eq(organizerRolesTable.name, role.name),
        ),
      );

    let roleId;
    if (existingRole.length > 0) {
      roleId = existingRole[0].id;
    } else {
      // Insert role if not exists
      const [insertedRole] = await db
        .insert(organizerRolesTable)
        .values({
          organizerId,
          name: role.name,
          description: role.description,
          isDefault: role.isDefault,
        })
        .returning();
      roleId = insertedRole.id;
    }

    // Insert permissions for the role, skipping existing
    const existingPerms = await db
      .select()
      .from(organizerRolePermissionsTable)
      .where(eq(organizerRolePermissionsTable.roleId, roleId));
    const existingPermKeys = new Set(existingPerms.map((p) => p.permissionKey));

    const toInsert = role.permissions
      .filter((permissionKey) => !existingPermKeys.has(permissionKey))
      .map((permissionKey) => ({ roleId, permissionKey }));

    if (toInsert.length > 0) {
      await db.insert(organizerRolePermissionsTable).values(toInsert);
    }
  }
}

// Usage: node seed-default-roles.ts <organizerId>
const organizerId = process.argv[2];
if (!organizerId) {
  console.error("Usage: tsx src/scripts/seed-default-roles.ts <organizerId>");
  process.exit(1);
}

seedDefaultRoles(organizerId)
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error("Failed to seed default roles:", err);
    process.exit(1);
  });
