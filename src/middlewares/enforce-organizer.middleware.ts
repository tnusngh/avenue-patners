import type { Context, Next } from "hono";
import logger from "../lib/logger";
import { type Organizer } from "../db/schema/organizer/organizers.db";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "../config/status-codes";
import { createMiddleware } from "hono/factory";
import type { User } from "../db/schema";
import type { Session } from "../db/schema/user/sessions.db";
import { OrganizerService } from "../db/services/organizer.service";
import { UserRole } from "@/db/schema/user/users.db";

interface Env {
  Variables: {
    user: User;
    session: Session;
    organizers: Organizer[];
  };
}

/**
 * Check if the user is an organizer and set the organizerId in the context
 */
export const enforceOrganizerMiddleware = createMiddleware<Env>(async (c: Context, next: Next) => {
  try {
    const user = c.var.user;

    const organizers = await OrganizerService.getAllAccessibleByUserId(user.id, {
      userRole: user.role,
    });

    logger.info(`User ${user.id} has access to ${organizers.length} organizers in middleware`, {
      module: "organizer",
      action: "enforceOrganizerMiddleware",
      userId: user.id,
      organizerIds: organizers.map((org) => org.id),
    });

    if ((!organizers || !organizers.length) && user.role !== UserRole.SUPER_ADMIN) {
      throw new HTTPException(StatusCodes.HTTP_403_FORBIDDEN, {
        message: "You are not an organizer",
        res: c.json({ message: "You are not an organizer" }, StatusCodes.HTTP_403_FORBIDDEN),
      });
    }

    c.set("organizers", organizers);

    await next();
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }

    logger.error("Error checking organizer", {
      module: "organizer",
      action: "checkOrganizerMiddleware",
      error: error instanceof Error ? error.message : "Unknown error",
    });

    throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
      message: "Internal Server Error",
      res: c.json({ message: "Internal Server Error" }, StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR),
    });
  }
});
