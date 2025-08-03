import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
// import Redis, { Cluster } from "ioredis";
import { Pool } from "pg";

export async function handler() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool);

  // const redis = process.env.REDIS_CLUSTER
  //   ? new Cluster([{ host: process.env.REDIS_HOST, port: Number(process.env.REDIS_PORT) }], {
  //       redisOptions: {
  //         enableAutoPipelining: true,
  //         tls: { checkServerIdentity: () => undefined },
  //         username: process.env.REDIS_USERNAME,
  //         password: process.env.REDIS_PASSWORD,
  //       },
  //     })
  //   : new Redis({
  //       host: process.env.REDIS_HOST,
  //       port: Number(process.env.REDIS_PORT),
  //       username: process.env.REDIS_USERNAME,
  //       password: process.env.REDIS_PASSWORD,
  //     });

  // await Promise.all([migrate(db, { migrationsFolder: "./migrations" }), redis.flushall()]);
  await Promise.all([migrate(db, { migrationsFolder: "./migrations" })]);

  return {
    statusCode: 201,
    body: JSON.stringify({ message: "Migration Done" }),
  };
}
