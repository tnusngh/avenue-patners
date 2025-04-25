import type { Context, Next } from "hono";
import logger from "@/lib/logger";

import { verifyAccessToken } from "@/lib/jwt";

import { type JWTPayload } from "@/lib/jwt";
import { findSessionByUserIdService } from "../db/services/session.service";

export async function authMiddleware(c: Context, next: Next) {
  try {
    const authHeader = c.req.header("Authorization");

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return c.json({ message: "You must be logged in to access this resource" }, 401);
    }
    const token = authHeader.split(" ")[1];

    const payload = verifyAccessToken(token) as JWTPayload;

    // We'll check if the current session is valid by checking the user id
    const session = await findSessionByUserIdService(payload.userId);

    if (!session) {
      return c.json({ message: "Session not found" }, 401);
    }

    c.set("userId", payload.userId);
    c.set("sessionId", payload.sessionId);

    await next();
  } catch (error) {
    logger.error("Auth error:", error);
    return c.json({ message: "Invalid or expired token" }, 401);
  }
}
