import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "@/config/env";
import logger from "@/lib/logger";
import * as schema from "./schema";
import Redis from "ioredis";

const pool = new Pool({
  connectionString: env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

export const db = drizzle(pool, {
  schema,
  casing: "snake_case",
});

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
      error: error,
    });
    process.exit(1);
  }
}

export const redis = new Redis(env.REDIS_URL, {
  lazyConnect: true,
  maxRetriesPerRequest: null,
});

/**
 * Utility function to scan Redis keys matching a pattern
 * @param pattern The pattern to match keys against
 * @returns Array of matching keys
 */
export async function scanRedisKeys(pattern: string): Promise<string[]> {
  const keys: string[] = [];
  let cursor = 0;
  const SCAN_BATCH_SIZE = 100;

  do {
    const result = await redis.scan(cursor, "MATCH", pattern, "COUNT", SCAN_BATCH_SIZE);
    cursor = parseInt(result[0]);
    keys.push(...result[1]);
  } while (cursor !== 0);

  return keys;
}

/**
 * Utility function to delete Redis keys matching a pattern
 * @param pattern The pattern to match keys against
 */
export async function deleteRedisKeysByPattern(pattern: string): Promise<void> {
  let cursor = 0;
  const SCAN_BATCH_SIZE = 100; // Reduced scan batch size
  const DELETE_BATCH_SIZE = 50; // Reduced delete batch size

  do {
    const result = await redis.scan(cursor, "MATCH", pattern, "COUNT", SCAN_BATCH_SIZE);
    cursor = parseInt(result[0]);

    // Delete keys in smaller batches to avoid memory issues
    if (result[1].length > 0) {
      for (let i = 0; i < result[1].length; i += DELETE_BATCH_SIZE) {
        const batch = result[1].slice(i, i + DELETE_BATCH_SIZE);
        await redis.del(...batch);
      }
    }
  } while (cursor !== 0);
}

export async function connectRedis() {
  try {
    // ioredis connects automatically, but we can check the connection
    await redis.ping();
    logger.info("Redis connected successfully", {
      module: "db",
      action: "connection:connect",
    });
  } catch (error) {
    logger.error("Redis connection error:", {
      module: "db",
      action: "connection:connect",
      error: error,
    });
    process.exit(1);
  }
}
