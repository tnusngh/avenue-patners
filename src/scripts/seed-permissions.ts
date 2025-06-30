import { db } from "@/db/connection";
import { permissionsTable } from "@/db/schema/common/permissions.db";
import { permissions } from "@/constants/permissions";
import { defaultRoles } from "@/constants/default-roles";

async function seedPermissions() {
  const existing = await db.select().from(permissionsTable);
  const existingKeys = new Set(existing.map((p) => p.key));

  const toInsert = permissions.filter((perm) => !existingKeys.has(perm.key));

  if (toInsert.length === 0) {
    console.log("All permissions already seeded.");
    process.exit(0);
  }

  await db.insert(permissionsTable).values(toInsert);
  console.log(`Inserted ${toInsert.length} new permissions.`);

  const validPermissionKeys = new Set(permissions.map((p) => p.key));

  for (const role of defaultRoles) {
    for (const perm of role.permissions) {
      if (!validPermissionKeys.has(perm)) {
        throw new Error(
          `Permission key "${perm}" in role "${role.name}" does not exist in permissions.ts`,
        );
      }
    }
  }

  process.exit(0);
}

seedPermissions().catch((err) => {
  console.error("Failed to seed permissions:", err);
  process.exit(1);
});
