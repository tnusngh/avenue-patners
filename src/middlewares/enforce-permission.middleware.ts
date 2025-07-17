import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import type { User } from "@/db/schema";
import { UserRole } from "@/db/schema/user/users.db";
import { RBACService } from "@/db/services/rbac.service";
import { getUserMiddleware } from "./get-user.middleware";
import { enforceAuthMiddleware } from "./enforce-auth-middleware";

interface Env {
  Variables: {
    user: User;
  };
}

/**
 * Create an organizerId extractor function
 * @param type - "params" to extract from URL params, "body" to extract from request body
 * @param param - parameter name (for params type)
 */
export function createOrganizerIdExtractor(type: "params" | "body", param: string = "organizerId") {
  return async (c: any): Promise<string> => {
    if (type === "params") {
      const id = c.req.param(param) || c.req.query(param);
      if (!id) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: `Missing ${param} in URL parameters or query`,
          }),
        });
      }
      return id;
    } else {
      // For body type, clone the request to avoid consuming the stream
      try {
        const clonedRequest = c.req.raw.clone();
        const body = await clonedRequest.json();
        const organizerId = body.organizerId;
        if (!organizerId) {
          throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
            res: c.json({
              message: "Missing organizerId in request body",
            }),
          });
        }
        return organizerId;
      } catch (error) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Invalid JSON body or missing organizerId",
          }),
        });
      }
    }
  };
}

/**
 * Create an eventId extractor function
 * @param type - "params" to extract from URL params, "body" to extract from request body
 * @param param - parameter name (for params type)
 */
export function createEventIdExtractor(type: "params" | "body", param: string = "eventId") {
  return async (c: any): Promise<string | undefined> => {
    if (type === "params") {
      return c.req.param(param) || c.req.query(param);
    } else {
      try {
        const clonedRequest = c.req.raw.clone();
        const body = await clonedRequest.json();
        return body.eventId;
      } catch (error) {
        return undefined;
      }
    }
  };
}

/**
 * Create an organizerId extractor that gets it from an existing event
 * This is useful for update/delete operations where organizerId is not in the request
 */
export function createOrganizerIdFromEventExtractor(slugParam: string = "slug") {
  return async (c: any): Promise<string> => {
    // First try standard extraction methods
    try {
      return await createOrganizerIdExtractor("params")(c);
    } catch (error) {
      // If not found in params/query, try to get from event data
      const slug = c.req.param(slugParam);
      if (slug) {
        // Import EventService dynamically to avoid circular dependencies
        const { EventService } = await import("@/db/services/event.service");
        const event = await EventService.getBySlug(slug);
        if (event?.organizerId) {
          return event.organizerId;
        }
      }

      throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
        res: c.json({
          message: "Could not determine organizerId from request or event data",
        }),
      });
    }
  };
}

export function enforcePermissionMiddleware(
  permissionKeys: string | string[],
  options: {
    getOrganizerId: (c: any) => string | Promise<string>;
    getEventId?: (c: any) => string | undefined | Promise<string | undefined>;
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

      // Organizer-level Administrator bypass
      const organizerId = await options.getOrganizerId(c);
      const eventId = options.getEventId ? await options.getEventId(c) : undefined;

      if (!organizerId) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Missing organizerId for permission check",
          }),
        });
      }

      // Check if user is an Administrator for this organizer
      // const userRoles = await RBACService.getUserRoles({ userId: user.id, organizerId, eventId });
      // if (userRoles.some((r) => r.role?.name === "Administrator")) {
      //   logger.info("Bypassing permission check for organizer Administrator", {
      //     module: "auth",
      //     action: "middleware:enforcePermissionMiddleware",
      //     userId: user.id,
      //     organizerId,
      //   });
      //   return await next();
      // }

      const permissions = Array.isArray(permissionKeys) ? permissionKeys : [permissionKeys];

      console.log("Required permissions:", permissions);

      const hasPermission = await RBACService.userHasAnyPermission({
        userId: user.id,
        organizerId,
        eventId,
        permissionKeys: [...permissions, "system.admin"], // Include system.admin for admin bypass
      });

      console.log("User has permission:", hasPermission);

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

/**
 * Dynamic permission middleware factory
 * Use this instead of creating individual helper functions for each permission
 */
export function requirePermission(
  permissionKey: string | string[],
  options?: {
    getOrganizerId?: (c: any) => string | Promise<string>;
    getEventId?: (c: any) => string | undefined | Promise<string | undefined>;
  },
) {
  const defaultOptions = {
    getOrganizerId: (c: any) => c.req.param("organizerId") || c.req.query("organizerId"),
    getEventId: (c: any) => c.req.param("eventId") || c.req.query("eventId"),
    ...options,
  };

  return enforcePermissionMiddleware(permissionKey, defaultOptions);
}

/**
 * Common permission patterns - more flexible approach
 */
export const PermissionGuards = {
  // Event permissions
  events: {
    create: (options?: any) => requirePermission("events.create", options),
    read: (options?: any) => requirePermission("events.read", options),
    update: (options?: any) => requirePermission("events.update", options),
    delete: (options?: any) => requirePermission("events.delete", options),
    checkin: (options?: any) => requirePermission("events.checkin", options),

    // Event sub-resource permissions
    categories: {
      create: (options?: any) => requirePermission("events.categories.create", options),
      update: (options?: any) => requirePermission("events.categories.update", options),
      delete: (options?: any) => requirePermission("events.categories.delete", options),
    },
    promos: {
      create: (options?: any) => requirePermission("events.promos.create", options),
      read: (options?: any) => requirePermission("events.promos.read", options),
      update: (options?: any) => requirePermission("events.promos.update", options),
    },
    tickets: {
      comp: (options?: any) => requirePermission("events.tickets.comp", options),
      walkin: (options?: any) => requirePermission("events.tickets.walkin", options),
    },
  },

  // Sales & Finance permissions
  sales: {
    read: (options?: any) => requirePermission("sales.read", options),
    refund: (options?: any) => requirePermission("sales.refund", options),
  },

  // Analytics permissions
  analytics: {
    read: (options?: any) => requirePermission("analytics.read", options),
    export: (options?: any) => requirePermission("analytics.export", options),
  },

  // Team management permissions
  team: {
    read: (options?: any) => requirePermission("team.read", options),
    manage: (options?: any) => requirePermission("team.manage", options),
  },

  // Customer permissions
  customers: {
    read: (options?: any) => requirePermission("customers.read", options),
    restrict: (options?: any) => requirePermission("customers.restrict", options),
  },

  // Payment permissions
  payments: {
    payouts: (options?: any) => requirePermission("payments.payouts", options),
    refunds: (options?: any) => requirePermission("payments.refunds", options),
  },

  // Admin permissions
  admin: {
    users: (options?: any) => requirePermission("admin.users", options),
  },

  system: {
    admin: (options?: any) => requirePermission("system.admin", options),
  },

  // Upload permissions
  uploads: {
    create: (options?: any) => requirePermission("uploads.create", options),
  },

  marketing: {
    campaigns: {
      trigger: (options?: any) => requirePermission("marketing.campaigns.trigger", options),
    },
  },

  // Custom permission checker
  custom: (permission: string | string[], options?: any) => requirePermission(permission, options),
};

/**
 * Convenience functions for common patterns
 */
export const Auth = {
  // Require any of multiple permissions
  requireAny: (permissions: string[], options?: any) => requirePermission(permissions, options),

  // Require all permissions
  requireAll: (...permissions: string[]) => permissions.map((p) => requirePermission(p)),

  // Context-aware permission (auto-detects organizerId/eventId from route params)
  contextual: (permission: string | string[]) => requirePermission(permission),

  // Organization-level permission (no event context)
  organization: (permission: string | string[]) =>
    requirePermission(permission, {
      getEventId: () => undefined,
    }),

  // Event-specific permission
  event: (permission: string | string[], getEventId?: (c: any) => string) =>
    requirePermission(permission, {
      getEventId: getEventId || ((c: any) => c.req.param("eventId") || c.req.query("eventId")),
    }),
};

/**
 * Creates a complete RBAC middleware that includes authentication and permission checking
 */
export function createRBACMiddleware(
  permissionKeys: string | string[],
  options: {
    getOrganizerId: (c: any) => string;
    getEventId?: (c: any) => string | undefined;
  },
) {
  return [
    getUserMiddleware,
    enforceAuthMiddleware,
    enforcePermissionMiddleware(permissionKeys, options),
  ];
}
