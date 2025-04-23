import "reflect-metadata"; // used for typegoose
import "dotenv/config";
import { Hono } from "hono";
import { env } from "@/config/env";
import { connectDB, connectRedis } from "@/db/connection";
import v1Router from "./api/v1";
import logger from "@/lib/logger";
import { logger as honoLogger } from "hono/logger";
import { serve } from "@hono/node-server";

const app = new Hono();

app.use(honoLogger());

// Routes
app.route("/api/v1", v1Router);

// Health check
app.get("/health", (c) => c.json({ status: "ok" }));

// Start server
async function start() {
  try {
    await connectDB();
    await connectRedis();
    const port = env.PORT;
    logger.info(`Server running on port ${port}`);
  } catch (error) {
    logger.error("Failed to start server:", error);
    process.exit(1);
  }
}

void start();

serve({
  fetch: app.fetch,
  port: env.PORT,
});
