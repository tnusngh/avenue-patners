import { Hono } from "hono";
import { env } from "@/config/env";
import { connectDB } from "@/db/connection";
import v1Router from "./api/v1";

const app = new Hono();

// Routes
app.route("/api/v1", v1Router);

// Health check
app.get("/health", (c) => c.json({ status: "ok" }));

// Start server
const start = async () => {
  try {
    await connectDB();
    const port = env.PORT;
    console.log(`Server running on port ${port}`);
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
};

start();

export default {
  port: env.PORT,
  fetch: app.fetch,
};
