import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import "dotenv/config";

export async function runMigrations() {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error("DATABASE_URL environment variable is required");
  }

  // Create postgres pool (same as in lambdas/migrator.ts)
  const pool = new Pool({ connectionString });
  const db = drizzle(pool);

  // Run migrations using Drizzle's migrate function (same as working migrator.ts)
  await migrate(db, { migrationsFolder: "./drizzle" });

  // Close pool
  await pool.end();

  return { message: "Migration Done" };
}

// Run migrations if this file is executed directly
if (require.main === module) {
  runMigrations()
    .then(() => {
      console.warn("✅ Migrations completed successfully!");
      process.exit(0);
    })
    .catch((error) => {
      console.error("❌ Migration failed:", error);
      process.exit(1);
    });
}
