import "reflect-metadata"; // used for typegoose
import "dotenv/config";
import { Hono } from "hono";
import { env } from "@/config/env";
import { connectDB, connectRedis } from "@/db/connection";
import v1Router from "./api/v1";
import logger from "@/lib/logger";
import { serve } from "@hono/node-server";
import { httpLoggerMiddleware } from "./middlewares/http-logger.middleware";
import { cors } from "hono/dist/types/middleware/cors";

const app = new Hono();

app.use(cors());
app.use(httpLoggerMiddleware);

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
    logger.info(`Server running on port ${port}`, {
      module: "system",
      action: "startup",
    });
  } catch (error) {
    logger.error("Failed to start server", {
      module: "system",
      action: "startup",
      error: error instanceof Error ? error.message : "Unknown error",
    });
    process.exit(1);
  }
}

void start();

serve({
  fetch: app.fetch,
  port: env.PORT,
});
