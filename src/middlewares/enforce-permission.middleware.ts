import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import type { User } from "@/db/schema";
import { UserRole } from "@/db/schema/user/users.db";
import { RBACService } from "@/db/services/rbac.service";
import { getUserMiddleware } from "./get-user.middleware";
import { enforceAuthMiddleware } from "./enforce-auth-middleware";
import { PermissionKey } from "@/constants/permissions";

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

      const hasPermission = await RBACService.userHasAnyPermission({
        userId: user.id,
        organizerId,
        eventId,
        permissionKeys: [...permissions, PermissionKey.SYSTEM_ADMIN], // Use enum for admin bypass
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
    create: (options?: any) => requirePermission(PermissionKey.EVENT_CREATE, options),
    read: (options?: any) => requirePermission(PermissionKey.EVENT_READ, options),
    update: (options?: any) => requirePermission(PermissionKey.EVENT_UPDATE, options),
    delete: (options?: any) => requirePermission(PermissionKey.EVENT_DELETE, options),
    checkin: (options?: any) => requirePermission(PermissionKey.EVENT_CHECKIN, options),
    // Event sub-resource permissions
    categories: {
      create: (options?: any) => requirePermission(PermissionKey.EVENT_CATEGORY_CREATE, options),
      update: (options?: any) => requirePermission(PermissionKey.EVENT_CATEGORY_UPDATE, options),
      delete: (options?: any) => requirePermission(PermissionKey.EVENT_CATEGORY_DELETE, options),
    },
    promos: {
      create: (options?: any) => requirePermission(PermissionKey.EVENT_PROMO_CREATE, options),
      read: (options?: any) => requirePermission(PermissionKey.EVENT_PROMO_READ, options),
      update: (options?: any) => requirePermission(PermissionKey.EVENT_PROMO_UPDATE, options),
      delete: (options?: any) => requirePermission(PermissionKey.EVENT_PROMO_DELETE, options),
    },
    tickets: {
      comp: (options?: any) => requirePermission(PermissionKey.EVENT_TICKET_COMP, options),
      walkin: (options?: any) => requirePermission(PermissionKey.EVENT_TICKET_WALKIN, options),
      read: (options?: any) => requirePermission(PermissionKey.EVENT_TICKET_READ, options),
      update: (options?: any) => requirePermission(PermissionKey.EVENT_TICKET_UPDATE, options),
    },
  },
  // Sales & Finance permissions
  sales: {
    read: (options?: any) => requirePermission(PermissionKey.SALES_READ, options),
    refund: (options?: any) => requirePermission(PermissionKey.SALES_REFUND, options),
  },
  // Analytics permissions
  analytics: {
    read: (options?: any) => requirePermission(PermissionKey.ANALYTICS_READ, options),
    export: (options?: any) => requirePermission(PermissionKey.ANALYTICS_EXPORT, options),
  },
  // Team management permissions
  team: {
    read: (options?: any) => requirePermission(PermissionKey.TEAM_READ, options),
    manage: (options?: any) => requirePermission(PermissionKey.TEAM_MANAGE, options),
    roleManage: (options?: any) => requirePermission(PermissionKey.TEAM_ROLE_MANAGE, options),
    permissionView: (options?: any) =>
      requirePermission(PermissionKey.TEAM_PERMISSION_VIEW, options),
  },
  // Customer permissions
  customers: {
    read: (options?: any) => requirePermission(PermissionKey.CUSTOMER_READ, options),
    restrict: (options?: any) => requirePermission(PermissionKey.CUSTOMER_RESTRICT, options),
  },
  // Payment permissions
  payments: {
    payouts: (options?: any) => requirePermission(PermissionKey.PAYMENTS_PAYOUTS, options),
    refunds: (options?: any) => requirePermission(PermissionKey.PAYMENTS_REFUNDS, options),
  },
  // Admin permissions
  admin: {
    users: (options?: any) => requirePermission(PermissionKey.ADMIN_USERS, options),
  },
  system: {
    admin: (options?: any) => requirePermission(PermissionKey.SYSTEM_ADMIN, options),
  },
  // Upload permissions
  uploads: {
    create: (options?: any) => requirePermission(PermissionKey.UPLOAD_CREATE, options),
  },
  marketing: {
    campaigns: {
      trigger: (options?: any) =>
        requirePermission(PermissionKey.MARKETING_CAMPAIGN_TRIGGER, options),
    },
  },
  // Organizer permissions
  organizer: {
    profileRead: (options?: any) =>
      requirePermission(PermissionKey.ORGANIZER_PROFILE_READ, options),
    profileUpdate: (options?: any) =>
      requirePermission(PermissionKey.ORGANIZER_PROFILE_UPDATE, options),
    statsRead: (options?: any) => requirePermission(PermissionKey.ORGANIZER_STATS_READ, options),
  },
  // Custom permission checker
  custom: (permission: PermissionKey | PermissionKey[], options?: any) =>
    requirePermission(permission, options),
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
