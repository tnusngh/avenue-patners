import type { Context, Next } from "hono";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "../config/status-codes";
import type { User } from "@/db/schema";
import type { Session } from "@/db/schema/user/sessions.db";
import { createMiddleware } from "hono/factory";

interface Env {
  Variables: {
    user: User;
    session: Session;
  };
}

export const enforceAuthMiddleware = createMiddleware<Env>(async (c: Context, next: Next) => {
  try {
    const user = c.get("user") as User;

    if (!user) {
      throw new HTTPException(StatusCodes.HTTP_401_UNAUTHORIZED, {
        message: "You must be logged in to access this resource",
        res: c.json({ message: "You must be logged in to access this resource" }),
      });
    }

    await next();
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }

    logger.error("Auth error:", {
      module: "auth",
      action: "authMiddleware",
      error: error instanceof Error ? error.message : "Unknown error",
    });

    throw new HTTPException(StatusCodes.HTTP_401_UNAUTHORIZED, {
      message: "Invalid or expired token",
      res: c.json({ message: "Invalid or expired token" }),
    });
  }
});
