import type { Context, Next } from "hono";
import logger from "@/lib/logger";

import { verifyAccessToken } from "@/lib/jwt";

import { type JWTPayload } from "@/lib/jwt";

export async function authMiddleware(c: Context, next: Next) {
  try {
    const authHeader = c.req.header("Authorization");

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return c.json({ message: "Unauthorized" }, 401);
    }
    const token = authHeader.split(" ")[1];

    const payload = verifyAccessToken(token) as JWTPayload;

    // TODO: Validate session from DB or Redis

    c.set("userId", payload.userId);
    c.set("sessionId", payload.sessionId);

    await next();
  } catch (error) {
    logger.error("Auth error:", error);
    return c.json({ message: "Invalid or expired token" }, 401);
  }
}
