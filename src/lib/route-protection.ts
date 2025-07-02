/**
 * RBAC Route Protection Helper
 * 
 * This utility helps you quickly add permission checks to your existing routes
 * without having to rewrite them completely.
 */

import type { Context, MiddlewareHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { createPermissionChecker, PERMISSIONS } from "@/lib/permission-checker";
import { RBACService } from "@/db/services/rbac.service";
import type { User } from "@/db/schema";
import { UserRole } from "@/db/schema/user/users.db";

export interface RouteProtectionOptions {
  /** Required permission(s) - can be a single permission or array for OR logic */
  permissions: string | string[];
  
  /** How to extract organizerId from the request */
  getOrganizerId: (c: Context) => string;
  
  /** How to extract eventId from the request (optional) */
  getEventId?: (c: Context) => string | undefined;
  
  /** Custom error message for permission denial */
  errorMessage?: string;
  
  /** Whether to skip permission check for super admins (default: true) */
  skipForSuperAdmin?: boolean;
  
  /** Custom logic to run after permission is granted */
  onPermissionGranted?: (c: Context) => Promise<void> | void;
  
  /** Custom logic to run when permission is denied */
  onPermissionDenied?: (c: Context, requiredPermissions: string[]) => Promise<Response> | Response;
}

/**
 * Creates a middleware that protects a route with RBAC permissions
 */
export function protectRoute(options: RouteProtectionOptions): MiddlewareHandler {
  return async (c: Context, next) => {
    try {
      const user = c.var.user as User;

      if (!user) {
        throw new HTTPException(StatusCodes.HTTP_401_UNAUTHORIZED, {
          res: c.json({
            message: "Authentication required",
            code: "AUTH_REQUIRED"
          }),
        });
      }

      // Skip permission check for super admins (unless explicitly disabled)
      if (options.skipForSuperAdmin !== false && user.role === UserRole.SUPER_ADMIN) {
        if (options.onPermissionGranted) {
          await options.onPermissionGranted(c);
        }
        return await next();
      }

      const organizerId = options.getOrganizerId(c);
      const eventId = options.getEventId?.(c);

      if (!organizerId) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Organization ID is required for this action",
            code: "MISSING_ORGANIZER_ID"
          }),
        });
      }

      const permissions = Array.isArray(options.permissions) 
        ? options.permissions 
        : [options.permissions];

      const hasPermission = await RBACService.userHasAnyPermission({
        userId: user.id,
        organizerId,
        eventId,
        permissionKeys: permissions,
      });

      if (!hasPermission) {
        if (options.onPermissionDenied) {
          const response = await options.onPermissionDenied(c, permissions);
          throw new HTTPException(StatusCodes.HTTP_403_FORBIDDEN, { res: response });
        }

        const message = options.errorMessage || 
          `You don't have the required permissions: ${permissions.join(', ')}`;

        throw new HTTPException(StatusCodes.HTTP_403_FORBIDDEN, {
          res: c.json({
            message,
            code: "INSUFFICIENT_PERMISSIONS",
            requiredPermissions: permissions,
          }),
        });
      }

      if (options.onPermissionGranted) {
        await options.onPermissionGranted(c);
      }

      return await next();
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error during permission check",
          code: "PERMISSION_CHECK_ERROR"
        }),
      });
    }
  };
}

/**
 * Common permission configurations for quick use
 */
export const CommonPermissions = {
  // Event permissions
  viewEvents: (getOrganizerId: (c: Context) => string, getEventId?: (c: Context) => string) =>
    protectRoute({
      permissions: PERMISSIONS.EVENT_VIEW,
      getOrganizerId,
      getEventId,
      errorMessage: "You don't have permission to view events"
    }),

  editEvents: (getOrganizerId: (c: Context) => string, getEventId?: (c: Context) => string) =>
    protectRoute({
      permissions: PERMISSIONS.EVENT_EDIT,
      getOrganizerId,
      getEventId,
      errorMessage: "You don't have permission to edit events"
    }),

  createEvents: (getOrganizerId: (c: Context) => string) =>
    protectRoute({
      permissions: PERMISSIONS.EVENT_CREATE,
      getOrganizerId,
      errorMessage: "You don't have permission to create events"
    }),

  deleteEvents: (getOrganizerId: (c: Context) => string, getEventId?: (c: Context) => string) =>
    protectRoute({
      permissions: PERMISSIONS.EVENT_DELETE,
      getOrganizerId,
      getEventId,
      errorMessage: "You don't have permission to delete events"
    }),

  // Finance permissions
  viewFinance: (getOrganizerId: (c: Context) => string, getEventId?: (c: Context) => string) =>
    protectRoute({
      permissions: PERMISSIONS.FINANCE_VIEW,
      getOrganizerId,
      getEventId,
      errorMessage: "You don't have permission to view financial data"
    }),

  manageFinance: (getOrganizerId: (c: Context) => string, getEventId?: (c: Context) => string) =>
    protectRoute({
      permissions: PERMISSIONS.FINANCE_MANAGE,
      getOrganizerId,
      getEventId,
      errorMessage: "You don't have permission to manage finances"
    }),

  // Team permissions
  viewTeam: (getOrganizerId: (c: Context) => string) =>
    protectRoute({
      permissions: PERMISSIONS.TEAM_MANAGE, // Using TEAM_MANAGE since there's no TEAM_VIEW
      getOrganizerId,
      errorMessage: "You don't have permission to view team members"
    }),

  manageTeam: (getOrganizerId: (c: Context) => string) =>
    protectRoute({
      permissions: PERMISSIONS.TEAM_MANAGE,
      getOrganizerId,
      errorMessage: "You don't have permission to manage team members"
    }),

  // Analytics permissions
  viewAnalytics: (getOrganizerId: (c: Context) => string, getEventId?: (c: Context) => string) =>
    protectRoute({
      permissions: PERMISSIONS.ANALYTICS_VIEW,
      getOrganizerId,
      getEventId,
      errorMessage: "You don't have permission to view analytics"
    }),

  // Ticket permissions
  checkinTickets: (getOrganizerId: (c: Context) => string, getEventId?: (c: Context) => string) =>
    protectRoute({
      permissions: PERMISSIONS.TICKET_CHECKIN,
      getOrganizerId,
      getEventId,
      errorMessage: "You don't have permission to check in tickets"
    }),
};

/**
 * Helper to check permissions within handlers without middleware
 */
export async function checkPermissionInHandler(
  c: Context,
  permissions: string | string[],
  organizerId: string,
  eventId?: string
): Promise<boolean> {
  const user = c.var.user as User;

  if (!user) {
    throw new HTTPException(StatusCodes.HTTP_401_UNAUTHORIZED, {
      res: c.json({ message: "Authentication required" }),
    });
  }

  // Super admin bypass
  if (user.role === UserRole.SUPER_ADMIN) {
    return true;
  }

  const permissionList = Array.isArray(permissions) ? permissions : [permissions];

  return await RBACService.userHasAnyPermission({
    userId: user.id,
    organizerId,
    eventId,
    permissionKeys: permissionList,
  });
}

/**
 * Decorator-style function for adding permission checks to handlers
 */
export function requiresPermission(
  permissions: string | string[],
  getOrganizerId: (c: Context) => string,
  getEventId?: (c: Context) => string
) {
  return function (target: any, propertyKey: string, descriptor: PropertyDescriptor) {
    const originalMethod = descriptor.value;

    descriptor.value = async function (c: Context) {
      const organizerId = getOrganizerId(c);
      const eventId = getEventId?.(c);

      const hasPermission = await checkPermissionInHandler(c, permissions, organizerId, eventId);

      if (!hasPermission) {
        const permissionList = Array.isArray(permissions) ? permissions : [permissions];
        throw new HTTPException(StatusCodes.HTTP_403_FORBIDDEN, {
          res: c.json({
            message: `Missing required permissions: ${permissionList.join(', ')}`,
            requiredPermissions: permissionList,
          }),
        });
      }

      return await originalMethod.call(this, c);
    };

    return descriptor;
  };
}

/**
 * Helper to build permission-aware responses
 */
export async function buildPermissionAwareResponse(
  c: Context,
  organizerId: string,
  eventId?: string
) {
  const user = c.var.user as User;
  const permissionChecker = createPermissionChecker(user);

  const permissions: Record<string, boolean> = {};

  // Check common permissions
  const commonPerms = [
    'event:view', 'event:create', 'event:edit', 'event:delete', 'event:publish',
    'finance:view', 'finance:manage', 'finance:export',
    'team:view', 'team:manage', 'team:invite',
    'analytics:view', 'analytics:export',
    'ticket:checkin', 'ticket:validate'
  ];

  for (const perm of commonPerms) {
    try {
      permissions[perm] = await permissionChecker.hasPermission(perm, organizerId, eventId);
    } catch (error) {
      permissions[perm] = false;
    }
  }

  return {
    permissions,
    canManageThisResource: permissions['event:edit'] || permissions['event:manage'],
    canViewFinancials: permissions['finance:view'],
    canManageTeam: permissions['team:manage'],
    canViewAnalytics: permissions['analytics:view'],
  };
}

/**
 * Express-style middleware adapter (if you're migrating from Express)
 */
export function expressStylePermissionCheck(
  permissions: string | string[],
  options: {
    getOrganizerId?: (req: any) => string;
    getEventId?: (req: any) => string;
    organizerIdParam?: string;
    eventIdParam?: string;
  } = {}
) {
  return protectRoute({
    permissions,
    getOrganizerId: (c) => {
      if (options.getOrganizerId) return options.getOrganizerId(c.req);
      if (options.organizerIdParam) return c.req.param(options.organizerIdParam);
      return c.req.param('organizerId'); // Default
    },
    getEventId: (c) => {
      if (options.getEventId) return options.getEventId(c.req);
      if (options.eventIdParam) return c.req.param(options.eventIdParam);
      return c.req.param('eventId'); // Default
    },
  });
}

// Export commonly used permission constants for easy access
export { PERMISSIONS } from "@/lib/permission-checker";
