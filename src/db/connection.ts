import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "@/config/env";
import logger from "@/lib/logger";
import * as schema from "./schema";
import { createClient } from "redis";

const pool = new Pool({
  connectionString: env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

export const db = drizzle(pool, { schema });

export async function connectDB() {
  try {
    await pool.connect();
    logger.info("PostgreSQL connected successfully", {
      module: "db",
      action: "connection:connect",
    });
  } catch (error) {
    logger.error("PostgreSQL connection error:", {
      module: "db",
      action: "connection:connect",
      error: error instanceof Error ? error.message : "Unknown error",
    });
    process.exit(1);
  }
}

export const redis = createClient({ url: env.REDIS_URL });

export async function connectRedis() {
  try {
    await redis.connect();
    logger.info("Redis connected successfully", {
      module: "db",
      action: "connection:connect",
    });
  } catch (error) {
    logger.error("Redis connection error:", {
      module: "db",
      action: "connection:connect",
      error: error instanceof Error ? error.message : "Unknown error",
    });
    process.exit(1);
  }
}
