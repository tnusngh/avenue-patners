import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import type { User } from "@/db/schema";
import { UserRole } from "@/db/schema/user/users.db";
import { RBACService } from "@/db/services/rbac.service";

interface Env {
  Variables: {
    user: User;
  };
}

export function enforcePermissionMiddleware(
  permissionKeys: string | string[],
  options: {
    getOrganizerId: (c: any) => string;
    getEventId?: (c: any) => string | undefined;
  },
) {
  return createMiddleware<Env>(async (c, next) => {
    try {
      const user = c.var.user;

      if (!user) {
        throw new HTTPException(StatusCodes.HTTP_401_UNAUTHORIZED, {
          res: c.json({
            message: "You must be logged in to access this resource",
          }),
        });
      }

      // Super admin bypasses all permission checks
      if (user.role === UserRole.SUPER_ADMIN) {
        return await next();
      }

      const organizerId = options.getOrganizerId(c);
      const eventId = options.getEventId?.(c);

      if (!organizerId) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Missing organizerId for permission check",
          }),
        });
      }

      const permissions = Array.isArray(permissionKeys) ? permissionKeys : [permissionKeys];

      const hasPermission = await RBACService.userHasAnyPermission({
        userId: user.id,
        organizerId,
        eventId,
        permissionKeys: permissions,
      });

      if (!hasPermission) {
        logger.warn("Permission denied", {
          module: "auth",
          action: "middleware:enforcePermissionMiddleware",
          userId: user.id,
          organizerId,
          eventId,
          requiredPermissions: permissions,
        });

        throw new HTTPException(StatusCodes.HTTP_403_FORBIDDEN, {
          res: c.json({
            message: "You do not have the required permissions to access this resource",
            requiredPermissions: permissions,
          }),
        });
      }

      return await next();
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error checking permissions", {
        module: "auth",
        action: "middleware:enforcePermissionMiddleware",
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

// Helper middlewares for common permission patterns
export function enforceEventViewPermission(options: {
  getOrganizerId: (c: any) => string;
  getEventId?: (c: any) => string | undefined;
}) {
  return enforcePermissionMiddleware("event:view", options);
}

export function enforceEventEditPermission(options: {
  getOrganizerId: (c: any) => string;
  getEventId?: (c: any) => string | undefined;
}) {
  return enforcePermissionMiddleware("event:edit", options);
}

export function enforceTicketCheckinPermission(options: {
  getOrganizerId: (c: any) => string;
  getEventId?: (c: any) => string | undefined;
}) {
  return enforcePermissionMiddleware("ticket:checkin", options);
}

export function enforceFinanceViewPermission(options: {
  getOrganizerId: (c: any) => string;
  getEventId?: (c: any) => string | undefined;
}) {
  return enforcePermissionMiddleware("finance:view", options);
}

export function enforceAnalyticsViewPermission(options: {
  getOrganizerId: (c: any) => string;
  getEventId?: (c: any) => string | undefined;
}) {
  return enforcePermissionMiddleware("analytics:view", options);
}
