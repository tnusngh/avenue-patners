import { createMiddleware } from "hono/factory";
import type { Organizer, User } from "@/db/schema";
import type { Session } from "@/db/schema/user/sessions.db";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { UserRole } from "@/db/schema/user/users.db";

interface Env {
  Variables: {
    user: User;
    session: Session;
    organizers: Organizer[];
  };
}

/**
 * Creates a middleware that checks if the user is authorized for a specific organizer
 * @example
 * // In your route definition:
 * app.get('/organizers/:organizerId/events',
 *    enforceSameOrganizer('params', 'organizerId'),
 *    async (c) => { ... }
 * );
 *
 * // Or with a specific organizer ID:
 * app.get('/some-route',
 *    enforceSameOrganizer('value', 'specific-organizer-id'),
 *    async (c) => { ... }
 * );
 */
export function enforceSameOrganizer(type: "params" | "value", param: string) {
  return createMiddleware<Env>(async (c, next) => {
    try {
      // bypass middleware if user is super admin
      const user = c.var.user;

      if (user.role === UserRole.SUPER_ADMIN) {
        return await next();
      }

      const organizers = c.var.organizers;
      const organizerId = type === "params" ? c.req.param(param) : (await c.req.json()).organizerId;

      const isActualOrganizer = organizers.some((organizer) => organizer.id === organizerId);

      if (!isActualOrganizer) {
        throw new HTTPException(StatusCodes.HTTP_403_FORBIDDEN, {
          res: c.json({
            message: "You are not authorized to access this resource",
          }),
        });
      }

      return await next();
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error checking same organizer", {
        module: "organizer",
        action: "checkSameOrganizerMiddleware",
        error: err,
      });

      throw err;
    }
  });
}
