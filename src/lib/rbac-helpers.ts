import type { Context } from "hono";
import type { MiddlewareHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { createPermissionChecker, PERMISSIONS } from "@/lib/permission-checker";
import type { User } from "@/db/schema";

/**
 * Helper utilities to easily add RBAC to existing routes
 * These functions help you retrofit permission checking into existing handlers
 */

export interface PermissionOptions {
  organizerId?: string;
  eventId?: string;
  getOrganizerId?: (c: Context) => string;
  getEventId?: (c: Context) => string | undefined;
}

// Handler type definition
type HandlerFunction = (c: Context) => Promise<Response> | Response;

/**
 * Quick permission check that can be used inside any handler
 */
export async function requirePermission(
  c: Context,
  permission: string | string[],
  options: PermissionOptions
): Promise<void> {
  const user = c.var.user as User;
  
  if (!user) {
    throw new HTTPException(StatusCodes.HTTP_401_UNAUTHORIZED, {
      res: c.json({ message: "Authentication required" }),
    });
  }

  const organizerId = options.organizerId || options.getOrganizerId?.(c);
  const eventId = options.eventId || options.getEventId?.(c);

  if (!organizerId) {
    throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
      res: c.json({ message: "Organizer ID required for permission check" }),
    });
  }

  const permissionChecker = createPermissionChecker(user);
  const permissions = Array.isArray(permission) ? permission : [permission];
  
  const hasPermission = await permissionChecker.hasAnyPermission(permissions, organizerId, eventId);

  if (!hasPermission) {
    throw new HTTPException(StatusCodes.HTTP_403_FORBIDDEN, {
      res: c.json({
        message: "Insufficient permissions",
        requiredPermissions: permissions,
      }),
    });
  }
}

/**
 * Wrapper to easily add permission checking to existing handlers
 */
export function withPermissions(
  permissions: string | string[],
  options: PermissionOptions,
  handler: HandlerFunction
): HandlerFunction {
  return async (c: Context) => {
    await requirePermission(c, permissions, options);
    return handler(c);
  };
}

/**
 * Common permission checkers for specific use cases
 */
export const PermissionHelpers = {
  /**
   * Check if user can view events for an organizer
   */
  canViewEvents: async (c: Context, organizerId: string, eventId?: string) => {
    await requirePermission(c, PERMISSIONS.EVENT_VIEW, { organizerId, eventId });
  },

  /**
   * Check if user can edit events for an organizer
   */
  canEditEvents: async (c: Context, organizerId: string, eventId?: string) => {
    await requirePermission(c, PERMISSIONS.EVENT_EDIT, { organizerId, eventId });
  },

  /**
   * Check if user can view financial data
   */
  canViewFinances: async (c: Context, organizerId: string, eventId?: string) => {
    await requirePermission(c, PERMISSIONS.FINANCE_VIEW, { organizerId, eventId });
  },

  /**
   * Check if user can view analytics
   */
  canViewAnalytics: async (c: Context, organizerId: string, eventId?: string) => {
    await requirePermission(c, PERMISSIONS.ANALYTICS_VIEW, { organizerId, eventId });
  },

  /**
   * Check if user can check-in tickets
   */
  canCheckinTickets: async (c: Context, organizerId: string, eventId?: string) => {
    await requirePermission(c, PERMISSIONS.TICKET_CHECKIN, { organizerId, eventId });
  },
};

/**
 * Helper to get user permissions summary for frontend
 */
export async function getUserPermissionSummary(
  c: Context,
  organizerId: string,
  eventId?: string
) {
  const user = c.var.user as User;
  
  if (!user) {
    return {
      isAuthenticated: false,
      permissions: [],
      capabilities: {},
    };
  }

  const permissionChecker = createPermissionChecker(user);
  const summary = await permissionChecker.getPermissionSummary(organizerId, eventId);

  return {
    isAuthenticated: true,
    userId: user.id,
    permissions: summary.allPermissions,
    capabilities: {
      canViewEvents: summary.canViewEvents,
      canEditEvents: summary.canEditEvents,
      canCreateEvents: summary.canCreateEvents,
      canDeleteEvents: summary.canDeleteEvents,
      canCheckinTickets: summary.canCheckinTickets,
      canViewFinances: summary.canViewFinances,
      canViewAnalytics: summary.canViewAnalytics,
      canManageTeam: summary.canManageTeam,
      canManageRoles: summary.canManageRoles,
      isAdmin: summary.isAdmin,
    },
    scope: {
      organizerId,
      eventId: eventId || null,
    },
  };
}

/**
 * Middleware to inject user permissions into context
 */
export function injectPermissionsMiddleware(
  getOrganizerId: (c: Context) => string,
  getEventId?: (c: Context) => string | undefined
): MiddlewareHandler {
  return async (c, next) => {
    const organizerId = getOrganizerId(c);
    const eventId = getEventId?.(c);
    
    const permissionSummary = await getUserPermissionSummary(c, organizerId, eventId);
    
    // Inject permissions into context for easy access
    c.set("userPermissions", permissionSummary);
    
    await next();
  };
}

/**
 * Easy-to-use decorators for handlers
 */
export const RequirePermission = {
  /**
   * Require event view permission
   */
  eventView: (options: PermissionOptions) => (handler: HandlerFunction) => 
    withPermissions(PERMISSIONS.EVENT_VIEW, options, handler),

  /**
   * Require event edit permission
   */
  eventEdit: (options: PermissionOptions) => (handler: HandlerFunction) =>
    withPermissions(PERMISSIONS.EVENT_EDIT, options, handler),

  /**
   * Require finance view permission
   */
  financeView: (options: PermissionOptions) => (handler: HandlerFunction) =>
    withPermissions(PERMISSIONS.FINANCE_VIEW, options, handler),

  /**
   * Require analytics view permission
   */
  analyticsView: (options: PermissionOptions) => (handler: HandlerFunction) =>
    withPermissions(PERMISSIONS.ANALYTICS_VIEW, options, handler),

  /**
   * Require ticket checkin permission
   */
  ticketCheckin: (options: PermissionOptions) => (handler: HandlerFunction) =>
    withPermissions(PERMISSIONS.TICKET_CHECKIN, options, handler),

  /**
   * Require any of the specified permissions
   */
  anyOf: (permissions: string[], options: PermissionOptions) => (handler: HandlerFunction) =>
    withPermissions(permissions, options, handler),
};

/**
 * Conditional data helper - returns data only if user has permission
 */
export async function conditionalData<T>(
  c: Context,
  permission: string,
  organizerId: string,
  data: T,
  eventId?: string
): Promise<T | null> {
  try {
    await requirePermission(c, permission, { organizerId, eventId });
    return data;
  } catch {
    return null;
  }
}

/**
 * Helper for building permission-aware responses
 */
export class PermissionAwareResponse {
  private c: Context;
  private organizerId: string;
  private eventId?: string;
  private response: any = {};

  constructor(c: Context, organizerId: string, eventId?: string) {
    this.c = c;
    this.organizerId = organizerId;
    this.eventId = eventId;
  }

  /**
   * Add data to response
   */
  add(key: string, data: any): this {
    this.response[key] = data;
    return this;
  }

  /**
   * Add data only if user has permission
   */
  async addIfPermission(key: string, permission: string, data: any): Promise<this> {
    const conditionalValue = await conditionalData(this.c, permission, this.organizerId, data, this.eventId);
    if (conditionalValue !== null) {
      this.response[key] = conditionalValue;
    }
    return this;
  }

  /**
   * Add user capabilities to response
   */
  async addCapabilities(): Promise<this> {
    const summary = await getUserPermissionSummary(this.c, this.organizerId, this.eventId);
    this.response.userCapabilities = summary.capabilities;
    return this;
  }

  /**
   * Get the final response
   */
  build(): any {
    return this.response;
  }

  /**
   * Return JSON response
   */
  json(): Response {
    return this.c.json(this.response);
  }
}

/**
 * Create a permission-aware response builder
 */
export function createPermissionAwareResponse(
  c: Context,
  organizerId: string,
  eventId?: string
): PermissionAwareResponse {
  return new PermissionAwareResponse(c, organizerId, eventId);
}
