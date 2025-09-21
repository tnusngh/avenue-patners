import type { drizzle } from "drizzle-orm/node-postgres";
import { permissionsTable } from "@/db/schema/common/permissions.db";
import logger from "@/lib/logger";
import { permissions } from "../../constants/permissions";

export async function seedPermissions(db: ReturnType<typeof drizzle>) {
  logger.info("Seeding permissions", {
    module: "system",
    action: "seedPermissions",
    count: permissions.length,
  });

  try {
    // Insert permissions, ignore duplicates
    for (const permission of permissions) {
      await db.insert(permissionsTable).values(permission).onConflictDoNothing();
    }

    logger.info("Successfully seeded permissions", {
      module: "system",
      action: "seedPermissions",
      count: permissions.length,
    });
  } catch (error) {
    logger.error("Error seeding permissions", {
      module: "system",
      action: "seedPermissions",
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}
