import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import type { User } from "@/db/schema";
import type { UserRole } from "@/db/schema/user/users.db";

export function enforceUserRoleMiddleware(roles: UserRole[]) {
  return createMiddleware((c, next) => {
    try {
      const user = c.get("user") as User;

      console.log(user);

      if (!user) {
        throw new HTTPException(StatusCodes.HTTP_401_UNAUTHORIZED, {
          res: c.json({
            message: "You must be logged in to access this resource",
          }),
        });
      }

      if (!roles.includes(user.role)) {
        throw new HTTPException(StatusCodes.HTTP_403_FORBIDDEN, {
          res: c.json({
            message: "You do not have permission to access this resource",
          }),
        });
      }

      return next();
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error checking user role", {
        module: "auth",
        action: "middleware:enforceUserRoleMiddleware",
        error: err,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  });
}
