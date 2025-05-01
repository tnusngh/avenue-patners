import type { Context, Next } from "hono";
import logger from "@/lib/logger";
import { JWT } from "@/lib/jwt";
import { type JWTPayload } from "@/lib/jwt";
import { SessionService } from "../db/services/session.service";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "../config/status-codes";
import type { User } from "../db/schema";
import type { Session } from "../db/schema/user/sessions.db";
import { createMiddleware } from "hono/factory";
import { UserService } from "../db/services/user.service";

interface Env {
  Variables: {
    user: User;
    session: Session;
  };
}

export const authMiddleware = createMiddleware<Env>(async (c: Context, next: Next) => {
  try {
    const authHeader = c.req.header("Authorization");

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new HTTPException(StatusCodes.HTTP_401_UNAUTHORIZED, {
        message: "You must be logged in to access this resource",
        res: c.json({ message: "You must be logged in to access this resource" }),
      });
    }
    const token = authHeader.split(" ")[1];

    const payload = JWT.verifyAccessToken(token) as JWTPayload;

    // We'll check if the current session is valid by checking the user id
    const user = await UserService.getById(payload.userId);
    if (!user) {
      throw new HTTPException(StatusCodes.HTTP_401_UNAUTHORIZED, {
        res: c.json({ message: "invalid token" }),
      });
    }

    const session = await SessionService.getByUserId(payload.userId);

    if (!session) {
      throw new HTTPException(StatusCodes.HTTP_401_UNAUTHORIZED, {
        message: "Session not found",
        res: c.json({ message: "Session not found" }),
      });
    }

    c.set("user", user);
    c.set("session", session);

    await next();
  } catch (error) {
    logger.error("Auth error:", {
      module: "auth",
      action: "authMiddleware",
      error: error instanceof Error ? error.message : "Unknown error",
    });
    if (error instanceof HTTPException) {
      throw error;
    }
    throw new HTTPException(StatusCodes.HTTP_401_UNAUTHORIZED, {
      message: "Invalid or expired token",
      res: c.json({ message: "Invalid or expired token" }),
    });
  }
});
