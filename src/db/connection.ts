import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "@/config/env";
import logger from "@/lib/logger";
import * as schema from "./schema";
// import Redis, { Cluster } from "ioredis";

const pool = new Pool({
  connectionString: env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

export const db = drizzle(pool, { schema, casing: "snake_case" });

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

// export const redis = env.REDIS_CLUSTER
//   ? new Cluster([{ host: env.REDIS_HOST, port: env.REDIS_PORT }], {
//       redisOptions: {
//         enableAutoPipelining: true,
//         tls: { checkServerIdentity: () => undefined },
//         username: env.REDIS_USERNAME,
//         password: env.REDIS_PASSWORD,
//       },
//     })
//   : new Redis({
//       host: env.REDIS_HOST,
//       port: env.REDIS_PORT,
//       username: env.REDIS_USERNAME,
//       password: env.REDIS_PASSWORD,
//     });

// /**
//  * Utility function to scan Redis keys matching a pattern
//  * @param pattern The pattern to match keys against
//  * @returns Array of matching keys
//  */
// export async function scanRedisKeys(pattern: string): Promise<string[]> {
//   const keys: string[] = [];
//   let cursor = 0;
//   const SCAN_BATCH_SIZE = 100;

//   do {
//     const result = await redis.scan(cursor, "MATCH", pattern, "COUNT", SCAN_BATCH_SIZE);
//     cursor = parseInt(result[0]);
//     keys.push(...result[1]);
//   } while (cursor !== 0);

//   return keys;
// }

// /**
//  * Utility function to delete Redis keys matching a pattern
//  * @param pattern The pattern to match keys against
//  */
// export async function deleteRedisKeysByPattern(pattern: string): Promise<void> {
//   try {
//     // Use a smaller batch size for ValKey
//     const allKeys = await scanRedisKeys(pattern);

//     if (allKeys.length === 0) {
//       logger.info(`No keys found matching pattern "${pattern}"`, {
//         module: "db",
//         action: "redis:delete_keys",
//         pattern,
//       });
//       return;
//     }

//     logger.info(`Found ${allKeys.length} keys to delete for pattern "${pattern}"`, {
//       module: "db",
//       action: "redis:delete_keys",
//       pattern,
//       totalKeys: allKeys.length,
//     });

//     // Use smaller batch size for ValKey
//     const DELETE_BATCH_SIZE = 10; // Reduced from 50
//     let totalDeleted = 0;

//     for (let i = 0; i < allKeys.length; i += DELETE_BATCH_SIZE) {
//       const batch = allKeys.slice(i, i + DELETE_BATCH_SIZE);
//       if (batch.length > 0) {
//         try {
//           let deletedCount = 0;

//           // For Redis Cluster, delete keys one by one to avoid CROSSSLOT errors
//           if (env.REDIS_CLUSTER) {
//             for (const key of batch) {
//               try {
//                 const result = await Promise.race([
//                   redis.del(key),
//                   new Promise((_, reject) =>
//                     setTimeout(() => reject(new Error("Delete timeout")), 5000),
//                   ),
//                 ]);
//                 if (result === 1) {
//                   deletedCount++;
//                 }
//               } catch (keyError) {
//                 logger.error(`Error deleting key ${key}`, {
//                   module: "db",
//                   action: "redis:delete_keys_single_key_error",
//                   pattern,
//                   key,
//                   keyError,
//                 });
//                 // Continue with next key
//               }
//             }
//           } else {
//             // For non-cluster Redis, use batch delete
//             deletedCount = (await Promise.race([
//               redis.del(...batch),
//               new Promise((_, reject) =>
//                 setTimeout(() => reject(new Error("Delete timeout")), 5000),
//               ),
//             ])) as number;
//           }

//           totalDeleted += deletedCount;

//           logger.info(
//             `Deleted ${deletedCount} keys from batch ${Math.floor(i / DELETE_BATCH_SIZE) + 1}`,
//             {
//               module: "db",
//               action: "redis:delete_keys",
//               pattern,
//               batchSize: batch.length,
//               deletedCount,
//               batchNumber: Math.floor(i / DELETE_BATCH_SIZE) + 1,
//               isCluster: env.REDIS_CLUSTER,
//             },
//           );
//         } catch (batchError) {
//           logger.error(`Error deleting batch ${Math.floor(i / DELETE_BATCH_SIZE) + 1}`, {
//             module: "db",
//             action: "redis:delete_keys_batch_error",
//             pattern,
//             batchError,
//           });
//           // Continue with next batch instead of failing completely
//         }
//       }
//     }

//     logger.info(`Total keys deleted for pattern "${pattern}": ${totalDeleted}`, {
//       module: "db",
//       action: "redis:delete_keys_complete",
//       pattern,
//       totalDeleted,
//       expectedTotal: allKeys.length,
//     });
//   } catch (error) {
//     logger.error("Error deleting Redis keys by pattern", {
//       module: "db",
//       action: "redis:delete_keys",
//       pattern,
//       error: error,
//     });
//     throw error;
//   }
// }

// export async function connectRedis() {
//   try {
//     // ioredis connects automatically, but we can check the connection
//     await redis.ping();
//     logger.info("Redis connected successfully", {
//       module: "db",
//       action: "connection:connect",
//     });
//   } catch (error) {
//     logger.error("Redis connection error:", {
//       module: "db",
//       action: "connection:connect",
//       error: error,
//     });
//     process.exit(1);
//   }
// }
