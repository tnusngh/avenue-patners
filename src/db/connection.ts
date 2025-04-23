import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "@/config/env";
import logger from "@/lib/logger";
import * as schema from "./schema/users";
import { createClient } from "redis";

const pool = new Pool({
  connectionString:
    env.DATABASE_URL ||
    `postgresql://${env.POSTGRES_USER}:${env.POSTGRES_PASSWORD}@${env.POSTGRES_HOST}:${env.POSTGRES_PORT}/${env.POSTGRES_DB}`,
});

export const db = drizzle(pool, { schema });

export async function connectDB() {
  try {
    await pool.connect();
    logger.info("PostgreSQL connected successfully");
  } catch (error) {
    logger.error("PostgreSQL connection error:", error);
    process.exit(1);
  }
}

export const redis = createClient({ url: env.REDIS_URL });

export async function connectRedis() {
  try {
    await redis.connect();
    logger.info("Redis connected successfully");
  } catch (error) {
    logger.error("Redis connection error:", error);
    process.exit(1);
  }
}
