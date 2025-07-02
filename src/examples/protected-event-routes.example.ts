/**
 * Example: How to integrate RBAC into your existing Event routes
 * This shows practical implementation of permission checking
 */

import { Hono } from "hono";
import { 
  enforceEventViewPermission,
  enforceEventEditPermission,
  enforcePermissionMiddleware 
} from "@/middlewares/enforce-permission.middleware";
import { createPermissionChecker, PERMISSIONS } from "@/lib/permission-checker";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";

// Your existing handlers with RBAC integration
import { 
  getAllEventsHandler,
  getEventBySlugHandler,
  postEventHandler,
  updateEventHandler,
  deleteEventHandler 
} from "./handlers";

const eventRoutes = new Hono();

// ========================================
// PUBLIC ENDPOINTS (No Permission Required)
// ========================================

// Public: Get all discoverable events
eventRoutes.get("/", ...getAllEventsHandler);

// Public: Get event details by slug (for attendees)
eventRoutes.get("/:slug", ...getEventBySlugHandler);

// ========================================
// PROTECTED ENDPOINTS (Permission Required)
// ========================================

// Protected: Get organizer's events
eventRoutes.get("/organizer/:organizerId", 
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  enforceSameOrganizer("params", "organizerId"),
  enforceEventViewPermission({
    getOrganizerId: (c) => c.req.param("organizerId"),
  }),
  ...getAllOrganizerEventsHandler
);

// Protected: Create new event
eventRoutes.post("/", 
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  customZValidator("json", postEventSchema),
  enforceEventEditPermission({
    getOrganizerId: (c) => c.req.valid("json").organizerId,
  }),
  ...postEventHandler
);

// Protected: Update event
eventRoutes.patch("/:slug",
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  customZValidator("json", updateEventSchema),
  // Custom middleware to get organizerId from the event
  async (c, next) => {
    const slug = c.req.param("slug");
    const event = await EventService.getBySlug(slug);
    
    if (!event) {
      throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
        res: c.json({ message: "Event not found" }),
      });
    }
    
    c.set("event", event);
    c.set("organizerId", event.organizerId);
    await next();
  },
  enforceEventEditPermission({
    getOrganizerId: (c) => c.get("organizerId"),
    getEventId: (c) => c.get("event").id,
  }),
  ...updateEventHandler
);

// Protected: Delete event
eventRoutes.delete("/:slug",
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  // Fetch event middleware (reusable pattern)
  async (c, next) => {
    const slug = c.req.param("slug");
    const event = await EventService.getBySlug(slug);
    
    if (!event) {
      throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
        res: c.json({ message: "Event not found" }),
      });
    }
    
    c.set("event", event);
    c.set("organizerId", event.organizerId);
    await next();
  },
  // Require either event:edit OR event:delete permission
  enforcePermissionMiddleware([PERMISSIONS.EVENT_EDIT, PERMISSIONS.EVENT_DELETE], {
    getOrganizerId: (c) => c.get("organizerId"),
    getEventId: (c) => c.get("event").id,
  }),
  ...deleteEventHandler
);

// ========================================
// ADVANCED PERMISSION EXAMPLES
// ========================================

// Complex handler with dynamic permission checking
eventRoutes.post("/:eventId/bulk-action",
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  customZValidator("json", z.object({
    action: z.enum(["publish", "unpublish", "duplicate", "archive"]),
    organizerId: z.string().uuid(),
  })),
  async (c) => {
    const { action, organizerId } = c.req.valid("json");
    const eventId = c.req.param("eventId");
    const user = c.var.user;
    
    const permissionChecker = createPermissionChecker(user);
    
    // Different actions require different permissions
    const requiredPermissions = {
      publish: [PERMISSIONS.EVENT_EDIT],
      unpublish: [PERMISSIONS.EVENT_EDIT],
      duplicate: [PERMISSIONS.EVENT_CREATE, PERMISSIONS.EVENT_VIEW],
      archive: [PERMISSIONS.EVENT_DELETE],
    };
    
    const hasPermission = await permissionChecker.hasAllPermissions(
      requiredPermissions[action],
      organizerId,
      eventId
    );
    
    if (!hasPermission) {
      throw new HTTPException(StatusCodes.HTTP_403_FORBIDDEN, {
        res: c.json({
          message: `You don't have permission to ${action} events`,
          requiredPermissions: requiredPermissions[action],
        }),
      });
    }
    
    // Proceed with the action
    const result = await EventService.performBulkAction(eventId, action);
    
    return c.json({
      message: `Event ${action} completed successfully`,
      result,
    });
  }
);

// Handler that returns different data based on permissions
eventRoutes.get("/:eventId/dashboard",
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  // Minimum permission: event:view
  enforceEventViewPermission({
    getOrganizerId: (c) => c.req.query("organizerId") || "",
    getEventId: (c) => c.req.param("eventId"),
  }),
  async (c) => {
    const eventId = c.req.param("eventId");
    const organizerId = c.req.query("organizerId") || "";
    const user = c.var.user;
    
    const permissionChecker = createPermissionChecker(user);
    const permissions = await permissionChecker.getPermissionSummary(organizerId, eventId);
    
    // Base event data (everyone with event:view can see this)
    const event = await EventService.getById(eventId);
    const response: any = {
      event: {
        id: event.id,
        name: event.name,
        description: event.description,
        startDate: event.startDate,
        endDate: event.endDate,
      },
      userPermissions: permissions,
    };
    
    // Add financial data only if user has finance:view permission
    if (permissions.canViewFinances) {
      response.finances = {
        revenue: event.revenue,
        ticketsSold: event.ticketsSold,
        refunds: event.refunds,
      };
    }
    
    // Add analytics only if user has analytics:view permission
    if (permissions.canViewAnalytics) {
      response.analytics = {
        pageViews: event.pageViews,
        conversionRate: event.conversionRate,
        topTrafficSources: event.topTrafficSources,
      };
    }
    
    // Add team management options if user can manage team
    if (permissions.canManageTeam) {
      response.teamManagement = {
        canAddMembers: true,
        canAssignRoles: true,
        canRemoveMembers: true,
      };
    }
    
    return c.json(response);
  }
);

// ========================================
// MIDDLEWARE PATTERNS FOR REUSE
// ========================================

// Reusable middleware to fetch and validate event ownership
export const fetchEventMiddleware = async (c: any, next: any) => {
  const eventId = c.req.param("eventId") || c.req.param("slug");
  
  if (!eventId) {
    throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
      res: c.json({ message: "Event ID is required" }),
    });
  }
  
  const event = await EventService.getByIdOrSlug(eventId);
  
  if (!event) {
    throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
      res: c.json({ message: "Event not found" }),
    });
  }
  
  c.set("event", event);
  c.set("organizerId", event.organizerId);
  
  await next();
};

// Middleware to check if user is team member before detailed permission check
export const requireTeamMembershipMiddleware = async (c: any, next: any) => {
  const user = c.var.user;
  const organizerId = c.get("organizerId") || c.req.param("organizerId");
  const eventId = c.get("event")?.id;
  
  const permissionChecker = createPermissionChecker(user);
  const isTeamMember = await permissionChecker.isTeamMember(organizerId, eventId);
  
  if (!isTeamMember) {
    throw new HTTPException(StatusCodes.HTTP_403_FORBIDDEN, {
      res: c.json({
        message: "You are not a team member for this organizer/event",
      }),
    });
  }
  
  await next();
};

// Usage example with the reusable middleware
eventRoutes.get("/:eventId/team-dashboard",
  getUserMiddleware,
  enforceAuthMiddleware,
  fetchEventMiddleware,
  requireTeamMembershipMiddleware,
  enforceEventViewPermission({
    getOrganizerId: (c) => c.get("organizerId"),
    getEventId: (c) => c.get("event").id,
  }),
  async (c) => {
    // Handler logic here
    const event = c.get("event");
    const user = c.var.user;
    
    return c.json({
      message: "Team dashboard data",
      event: event.name,
      user: user.id,
    });
  }
);

export default eventRoutes;
