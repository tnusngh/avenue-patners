import mongoose from "mongoose";
import { env } from "@/config/env";
import logger from "@/lib/logger";

export async function connectDB() {
  try {
    await mongoose.connect(env.MONGODB_URI);
    logger.info("MongoDB connected successfully");
  } catch (error) {
    logger.error("MongoDB connection error:", error);
    process.exit(1);
  }
}
