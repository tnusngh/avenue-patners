import "reflect-metadata"; // used for typegoose
import "dotenv/config";
import { Hono } from "hono";
import { env } from "@/config/env";
import { connectDB, connectRedis } from "@/db/connection";
import v1Router from "./api/v1";
import logger from "@/lib/logger";
import { serve } from "@hono/node-server";
import morganMiddleware from "./middlewares/morgan.middleware";

const app = new Hono();

// Use Morgan with custom format
// WARNING: don't change this format, it's used for logging
const morganFormat =
  ':remote-addr - :remote-user [:date[clf]] ":method :url HTTP/:http-version" :status :res[content-length] ":referrer" ":user-agent"';
app.use(morganMiddleware(morganFormat));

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
