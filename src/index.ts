import "reflect-metadata"; // used for typegoose
import "dotenv/config";
import { Hono } from "hono";
import { env } from "@/config/env";
import { connectDB } from "@/db/connection";
import v1Router from "./api/v1";
import logger from "@/lib/logger";
import { serve } from "@hono/node-server";
import { httpLoggerMiddleware } from "./middlewares/http-logger.middleware";
import { cors } from "hono/cors";
import type { Server as HTTPServer } from "node:http";
import { Server } from "socket.io";

const app = new Hono();

app.use(cors({ origin: "*" }));
app.use(httpLoggerMiddleware);

app.get("/", (c) => c.json({ status: "ok" }));

// Health check endpoint for Docker
app.get("/health", (c) => c.json({ status: "healthy", timestamp: new Date().toISOString() }));

// Routes
app.route("/api/v1", v1Router);

// Start server
async function start() {
  try {
    await connectDB();
    const port = env.PORT;
    logger.info(`Server running on port ${port}`, {
      module: "system",
      action: "startup",
    });
  } catch (error) {
    logger.error("Failed to start server", {
      module: "system",
      action: "startup",
      error: error,
    });
    process.exit(1);
  }
}

void start();
const httpServer = serve({
  fetch: app.fetch,
  port: env.PORT,
});

const io = new Server(httpServer as HTTPServer);

// Socket.IO basic connection handler
io.on("connection", (socket) => {
  logger.info(`Socket connected: ${socket.id}`, {
    module: "sockets",
    action: "connection",
  });

  // Client should emit 'join-organizer-room' with { organizerId, userId }
  socket.on("join-organizer-room", ({ organizerId, userId }) => {
    if (organizerId) {
      void socket.join(`organizer:${organizerId}`);
      logger.info(`Socket ${socket.id} joined organizer room: organizer:${organizerId}`, {
        module: "sockets",
        action: "join-organizer-room",
        organizerId,
      });
    }
    if (userId) {
      void socket.join(`user:${userId}`);
      logger.info(`Socket ${socket.id} joined user room: user:${userId}`, {
        module: "sockets",
        action: "join-user-room",
        userId,
      });
    }
  });

  socket.on("disconnect", (reason) => {
    logger.info(`Socket disconnected: ${socket.id} (${reason})`, {
      module: "sockets",
      action: "disconnect",
    });
  });
});

export { io };
