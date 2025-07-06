import { db } from "@/db/connection";
import { organizerRolesTable, organizerRolePermissionsTable } from "@/db/schema/organizer/organizer_roles.db";
import { defaultRoles } from "@/constants/default-roles";
import { permissions } from "@/constants/permissions";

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
    // Insert role
    const [insertedRole] = await db
      .insert(organizerRolesTable)
      .values({
        organizerId,
        name: role.name,
        description: role.description,
        isDefault: role.isDefault,
      })
      .returning();

    // Insert permissions for the role
    await db.insert(organizerRolePermissionsTable).values(
      role.permissions.map((permissionKey) => ({
        roleId: insertedRole.id,
        permissionKey,
      })),
    );
    console.log(`Seeded role: ${role.name}`);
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
    console.log("Default roles seeded successfully.");
    process.exit(0);
  })
  .catch((err) => {
    console.error("Failed to seed default roles:", err);
    process.exit(1);
  });
