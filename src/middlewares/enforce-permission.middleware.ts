import { createMiddleware } from "hono/factory";
import type { MiddlewareHandler } from "hono";
import type { Context, Next } from "hono";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import type { User } from "@/db/schema";
import { UserRole } from "@/db/schema/user/users.db";
import { RBACService } from "@/db/services/rbac.service";
import { PermissionKey } from "@/constants/permissions";
import { OrganizerService } from "../db/services/organizer.service";
import { EventService } from "@/db/services/event.service";

interface Env {
  Variables: {
    user: User;
  };
}

type IdExtractor = (c: Context) => Promise<string | undefined>;

/**
 * Options for permission middleware
 */
type PermissionMiddlewareOptions = {
  getOrganizerId: IdExtractor;
  getEventId?: IdExtractor;
  /**
   * When true, enforces organizer-level permissions by not passing eventId to RBAC checks.
   * This is useful for analytics, organizer profile, and other organizer-scoped operations
   * that should not be restricted to specific events.
   */
  enforceOrganizerLevel?: boolean;
  getFromAllEvents?: boolean;
};

export function createOrganizerIdExtractor(
  type: "params" | "body",
  param: string = "organizerId",
): IdExtractor {
  return async (c: Context): Promise<string | undefined> => {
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

export function createEventIdExtractor(
  type: "params" | "body",
  param: string = "eventId",
): IdExtractor {
  return async (c: Context): Promise<string | undefined> => {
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

export function createOrganizerIdFromEventExtractor(slugParam: string = "slug"): IdExtractor {
  return async (c: Context): Promise<string> => {
    try {
      const id = await createOrganizerIdExtractor("params")(c);

      if (!id) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: `Missing organizerId in URL parameters or query`,
          }),
        });
      }
      return id;
    } catch (error) {
      const slug = c.req.param(slugParam);
      if (slug) {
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
  permissionKeys: PermissionKey | PermissionKey[],
  options: PermissionMiddlewareOptions,
): MiddlewareHandler<Env> {
  return createMiddleware<Env>(async (c: Context, next: Next) => {
    try {
      const user = c.var.user;
      if (!user) {
        throw new HTTPException(StatusCodes.HTTP_401_UNAUTHORIZED, {
          res: c.json({
            message: "You must be logged in to access this resource",
          }),
        });
      }
      if (user.role === UserRole.SUPER_ADMIN) {
        return await next();
      }

      const organizerId = await options.getOrganizerId(c);
      if (typeof organizerId !== "string" || !organizerId) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Missing organizerId for permission check",
          }),
        });
      }
      // At this point, organizerId is guaranteed to be a string
      const organizerIdStr: string = organizerId;

      // check if user is an owner of the organizer
      const organizerDetails = await OrganizerService.getById(organizerIdStr);
      if (organizerDetails?.userId === user.id) {
        return await next();
      }

      const eventId = options.getEventId ? await options.getEventId(c) : undefined;
      const permissions = Array.isArray(permissionKeys) ? permissionKeys : [permissionKeys];

      // If enforceOrganizerLevel is true, don't pass eventId to enforce organizer-level permissions
      const finalEventId = options.enforceOrganizerLevel ? null : eventId;

      const hasPermission = await RBACService.userHasAnyPermission({
        userId: user.id,
        organizerId: organizerIdStr,
        eventId: finalEventId,
        permissionKeys: [...permissions, PermissionKey.SYSTEM_ADMIN],
        getFromAllEvents: options.getFromAllEvents,
      });
      if (!hasPermission) {
        logger.warn("Permission denied", {
          module: "auth",
          action: "middleware:enforcePermissionMiddleware",
          userId: user.id,
          organizerId: organizerIdStr,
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

export function requirePermission(
  permissionKey: PermissionKey | PermissionKey[],
  options?: Partial<PermissionMiddlewareOptions>,
): MiddlewareHandler<Env> {
  const defaultOptions: PermissionMiddlewareOptions = {
    getOrganizerId: async (c: Context) => {
      // Check URL params first
      const paramId = c.req.param("organizerId") || c.req.query("organizerId");
      if (paramId) return paramId;

      // Check request body
      try {
        const clonedRequest = c.req.raw.clone();
        const body = await clonedRequest.json();
        return body.organizerId;
      } catch (error) {
        return undefined;
      }
    },
    getEventId: async (c: Context) => {
      // Check URL params first
      const paramId = c.req.param("eventId") || c.req.query("eventId");
      if (paramId) return paramId;

      // Check request body
      try {
        const clonedRequest = c.req.raw.clone();
        const body = await clonedRequest.json();
        return body.eventId;
      } catch (error) {
        return undefined;
      }
    },
    enforceOrganizerLevel: false, // Default to false for backward compatibility
    ...options,
  };
  return enforcePermissionMiddleware(permissionKey, defaultOptions);
}

export const PermissionGuards = {
  events: {
    create: (options?: Partial<PermissionMiddlewareOptions>) =>
      requirePermission(PermissionKey.EVENT_CREATE, options),
    read: (options?: Partial<PermissionMiddlewareOptions>) =>
      requirePermission(PermissionKey.EVENT_READ, options),
    update: (options?: Partial<PermissionMiddlewareOptions>) =>
      requirePermission(PermissionKey.EVENT_UPDATE, options),
    delete: (options?: Partial<PermissionMiddlewareOptions>) =>
      requirePermission(PermissionKey.EVENT_DELETE, options),
    checkin: (options?: Partial<PermissionMiddlewareOptions>) =>
      requirePermission(PermissionKey.EVENT_CHECKIN, options),
    categories: {
      create: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.EVENT_CATEGORY_CREATE, options),
      update: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.EVENT_CATEGORY_UPDATE, options),
      delete: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.EVENT_CATEGORY_DELETE, options),
    },
    promos: {
      create: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.EVENT_PROMO_CREATE, options),
      read: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.EVENT_PROMO_READ, options),
      update: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.EVENT_PROMO_UPDATE, options),
      delete: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.EVENT_PROMO_DELETE, options),
    },
    tickets: {
      comp: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.EVENT_TICKET_COMP, options),
      walkin: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.EVENT_TICKET_WALKIN, options),
      read: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.EVENT_TICKET_READ, options),
      update: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.EVENT_TICKET_UPDATE, options),
      delete: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.EVENT_TICKET_DELETE, options),
      email: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.EVENT_TICKET_EMAIL, options),
    },
    trackingLinks: {
      create: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.EVENT_TRACKING_LINK_CREATE, options),
      read: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.EVENT_TRACKING_LINK_READ, options),
      update: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.EVENT_TRACKING_LINK_UPDATE, options),
      delete: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.EVENT_TRACKING_LINK_DELETE, options),
    },
  },
  sales: {
    read: (options?: Partial<PermissionMiddlewareOptions>) =>
      requirePermission(PermissionKey.SALES_READ, options),
    refund: (options?: Partial<PermissionMiddlewareOptions>) =>
      requirePermission(PermissionKey.SALES_REFUND, options),
  },
  analytics: {
    read: (options?: Partial<PermissionMiddlewareOptions>) =>
      requirePermission(PermissionKey.ANALYTICS_READ, options),
    export: (options?: Partial<PermissionMiddlewareOptions>) =>
      requirePermission(PermissionKey.ANALYTICS_EXPORT, options),
  },
  team: {
    read: (options?: Partial<PermissionMiddlewareOptions>) =>
      requirePermission(PermissionKey.TEAM_READ, options),
    manage: (options?: Partial<PermissionMiddlewareOptions>) =>
      requirePermission(PermissionKey.TEAM_MANAGE, options),
    roleManage: (options?: Partial<PermissionMiddlewareOptions>) =>
      requirePermission(PermissionKey.TEAM_ROLE_MANAGE, options),
    permissionView: (options?: Partial<PermissionMiddlewareOptions>) =>
      requirePermission(PermissionKey.TEAM_PERMISSION_VIEW, options),
  },
  customers: {
    read: (options?: Partial<PermissionMiddlewareOptions>) =>
      requirePermission(PermissionKey.CUSTOMER_READ, options),
    restrict: (options?: Partial<PermissionMiddlewareOptions>) =>
      requirePermission(PermissionKey.CUSTOMER_RESTRICT, options),
    create: (options?: Partial<PermissionMiddlewareOptions>) =>
      requirePermission(PermissionKey.CUSTOMER_CREATE, options),
    update: (options?: Partial<PermissionMiddlewareOptions>) =>
      requirePermission(PermissionKey.CUSTOMER_UPDATE, options),
    delete: (options?: Partial<PermissionMiddlewareOptions>) =>
      requirePermission(PermissionKey.CUSTOMER_DELETE, options),
  },
  payments: {
    create: (options?: Partial<PermissionMiddlewareOptions>) =>
      requirePermission(PermissionKey.PAYMENTS_CREATE, options),
    read: (options?: Partial<PermissionMiddlewareOptions>) =>
      requirePermission(PermissionKey.PAYMENTS_READ, options),
    update: (options?: Partial<PermissionMiddlewareOptions>) =>
      requirePermission(PermissionKey.PAYMENTS_UPDATE, options),
    delete: (options?: Partial<PermissionMiddlewareOptions>) =>
      requirePermission(PermissionKey.PAYMENTS_DELETE, options),
    payouts: {
      create: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.PAYMENTS_PAYOUTS_CREATE, options),
      read: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.PAYMENTS_PAYOUTS_READ, options),
      update: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.PAYMENTS_PAYOUTS_UPDATE, options),
      delete: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.PAYMENTS_PAYOUTS_DELETE, options),
      withdraw: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.PAYMENTS_WALLET_WITHDRAW, options),
      deposit: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.PAYMENTS_WALLET_DEPOSIT, options),
    },
    refunds: {
      create: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.PAYMENTS_REFUNDS_CREATE, options),
      read: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.PAYMENTS_REFUNDS_READ, options),
      update: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.PAYMENTS_REFUNDS_UPDATE, options),
      delete: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.PAYMENTS_REFUNDS_DELETE, options),
    },
    wallet: {
      update: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.PAYMENTS_WALLET_UPDATE, options),
    },
  },
  admin: {
    users: (options?: Partial<PermissionMiddlewareOptions>) =>
      requirePermission(PermissionKey.ADMIN_USERS, options),
  },
  system: {
    admin: (options?: Partial<PermissionMiddlewareOptions>) =>
      requirePermission(PermissionKey.SYSTEM_ADMIN, options),
  },
  marketing: {
    campaigns: {
      create: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.MARKETING_CAMPAIGN_CREATE, options),
      trigger: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.MARKETING_CAMPAIGN_TRIGGER, options),
      read: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.MARKETING_CAMPAIGN_READ, options),
      update: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.MARKETING_CAMPAIGN_UPDATE, options),
      delete: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.MARKETING_CAMPAIGN_DELETE, options),
    },
    contactLists: {
      read: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.MARKETING_CONTACT_LIST_READ, options),
      create: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.MARKETING_CONTACT_LIST_CREATE, options),
      update: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.MARKETING_CONTACT_LIST_UPDATE, options),
      delete: (options?: Partial<PermissionMiddlewareOptions>) =>
        requirePermission(PermissionKey.MARKETING_CONTACT_LIST_DELETE, options),
    },
  },
  organizer: {
    profileRead: (options?: Partial<PermissionMiddlewareOptions>) =>
      requirePermission(PermissionKey.ORGANIZER_PROFILE_READ, options),
    profileUpdate: (options?: Partial<PermissionMiddlewareOptions>) =>
      requirePermission(PermissionKey.ORGANIZER_PROFILE_UPDATE, options),
    statsRead: (options?: Partial<PermissionMiddlewareOptions>) =>
      requirePermission(PermissionKey.ORGANIZER_STATS_READ, options),
  },
  custom: (
    permission: PermissionKey | PermissionKey[],
    options?: Partial<PermissionMiddlewareOptions>,
  ) => requirePermission(permission, options),
};
