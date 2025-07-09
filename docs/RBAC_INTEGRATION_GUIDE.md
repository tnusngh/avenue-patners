# RBAC Integration Guide - How to Use in Your Application

## Overview

This guide shows you exactly how to integrate the RBAC system into your existing Avenue application to protect endpoints and check permissions in real-world scenarios.

## 🔐 Protecting Existing Endpoints

### 1. Event Management Endpoints

Let's protect your existing event endpoints with the appropriate permissions:

```typescript
// src/modules/event/event.routes.ts
import { 
  enforceEventViewPermission,
  enforceEventEditPermission,
  enforcePermissionMiddleware
} from "@/middlewares/enforce-permission.middleware";

const eventRoutes = new Hono();

// Anyone can view public events (no permission needed)
eventRoutes.get("/", ...getAllEventsHandler);

// Protected: View organizer's events
eventRoutes.get("/:organizerId/events", 
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceEventViewPermission({
    getOrganizerId: (c) => c.req.param("organizerId"),
  }),
  ...getAllOrganizerEventsHandler
);

// Protected: Edit/Create events
eventRoutes.post("/", 
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceEventEditPermission({
    getOrganizerId: (c) => c.req.valid("json").organizerId,
  }),
  ...postEventHandler
);

// Protected: Edit specific event
eventRoutes.patch("/:slug",
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceEventEditPermission({
    getOrganizerId: (c) => {
      // You'd need to fetch the event first to get organizerId
      // Or pass it in the request body/headers
      return c.req.header("x-organizer-id") || "";
    },
    getEventId: (c) => c.req.param("slug"), // or convert slug to ID
  }),
  ...updateEventHandler
);

// Protected: Delete event
eventRoutes.delete("/:slug",
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceEventEditPermission({
    getOrganizerId: (c) => c.req.header("x-organizer-id") || "",
    getEventId: (c) => c.req.param("slug"),
  }),
  ...deleteEventHandler
);
```

### 2. Organizer Financial Endpoints

```typescript
// src/modules/organizer/organizer.routes.ts
import { enforceFinanceViewPermission } from "@/middlewares/enforce-permission.middleware";

// Protected: View sales data
organizerRouter.get("/:organizerId/sales",
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceFinanceViewPermission({
    getOrganizerId: (c) => c.req.param("organizerId"),
  }),
  ...getOrganizerSalesHandler
);

// Protected: View payouts
organizerRouter.get("/:organizerId/wallet/payouts",
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceFinanceViewPermission({
    getOrganizerId: (c) => c.req.param("organizerId"),
  }),
  ...getOrganizerPayoutsHandler
);

// Protected: Event sales with event-specific permissions
organizerRouter.get("/:organizerId/events/:eventId/sales",
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceFinanceViewPermission({
    getOrganizerId: (c) => c.req.param("organizerId"),
    getEventId: (c) => c.req.param("eventId"),
  }),
  ...getOrganizerEventSalesHandler
);
```

### 3. Ticket Check-in Endpoints

```typescript
// src/modules/organizer/organizer.routes.ts
import { enforceTicketCheckinPermission } from "@/middlewares/enforce-permission.middleware";

// Protected: Check-in tickets
organizerRouter.post("/:organizerId/events/checkin",
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceTicketCheckinPermission({
    getOrganizerId: (c) => c.req.param("organizerId"),
    getEventId: (c) => c.req.valid("json").eventId,
  }),
  ...postOrganizerEventCheckinHandler
);
```

### 4. Analytics Endpoints

```typescript
// src/modules/organizer/organizer.routes.ts
import { enforceAnalyticsViewPermission } from "@/middlewares/enforce-permission.middleware";

// Protected: View analytics
organizerRouter.post("/:organizerId/analytics/events",
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceAnalyticsViewPermission({
    getOrganizerId: (c) => c.req.param("organizerId"),
  }),
  ...postOrganizerEventAnalytics
);
```

## 🛡️ Advanced Permission Scenarios

### 1. Multiple Permissions (User needs ANY of them)

```typescript
// User needs either event:edit OR event:delete permission
eventRoutes.delete("/:eventId",
  getUserMiddleware,
  enforceAuthMiddleware,
  enforcePermissionMiddleware(["event:edit", "event:delete"], {
    getOrganizerId: (c) => c.req.header("x-organizer-id") || "",
    getEventId: (c) => c.req.param("eventId"),
  }),
  handler
);
```

### 2. Multiple Permissions (User needs ALL of them)

```typescript
// Create a custom middleware for requiring ALL permissions
function enforceAllPermissions(permissions: string[], options: any) {
  return createMiddleware(async (c, next) => {
    const user = c.var.user;
    const organizerId = options.getOrganizerId(c);
    const eventId = options.getEventId?.(c);

    // Check each permission individually
    for (const permission of permissions) {
      const hasPermission = await RBACService.userHasPermission({
        userId: user.id,
        organizerId,
        eventId,
        permissionKey: permission,
      });

      if (!hasPermission) {
        throw new HTTPException(StatusCodes.HTTP_403_FORBIDDEN, {
          res: c.json({
            message: `Missing required permission: ${permission}`,
          }),
        });
      }
    }

    return await next();
  });
}

// Usage: User needs BOTH finance:view AND analytics:view
organizerRouter.get("/:organizerId/comprehensive-report",
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceAllPermissions(["finance:view", "analytics:view"], {
    getOrganizerId: (c) => c.req.param("organizerId"),
  }),
  handler
);
```

### 3. Dynamic Permission Checking in Handlers

```typescript
// Inside your handler function
export const someComplexHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  async (c) => {
    const user = c.var.user;
    const { organizerId, eventId, action } = c.req.valid("json");

    // Dynamic permission checking based on action
    const requiredPermission = action === 'view' ? 'event:view' : 'event:edit';
    
    const hasPermission = await RBACService.userHasPermission({
      userId: user.id,
      organizerId,
      eventId,
      permissionKey: requiredPermission,
    });

    if (!hasPermission) {
      throw new HTTPException(StatusCodes.HTTP_403_FORBIDDEN, {
        res: c.json({
          message: `You don't have permission to ${action} this resource`,
        }),
      });
    }

    // Proceed with the action
    // ... your business logic here
  }
);
```

## 🔄 Middleware Chain Examples

### Complete Protection Chain

```typescript
// A typical protected endpoint with full middleware chain
organizerRouter.patch("/:organizerId/events/:eventId",
  // 1. Get user from session/token
  getUserMiddleware,
  
  // 2. Ensure user is authenticated
  enforceAuthMiddleware,
  
  // 3. Ensure user is an organizer
  enforceOrganizerMiddleware,
  
  // 4. Ensure user has access to this specific organizer
  enforceSameOrganizer("params", "organizerId"),
  
  // 5. Validate request body
  customZValidator("json", updateEventSchema),
  
  // 6. Check RBAC permissions
  enforceEventEditPermission({
    getOrganizerId: (c) => c.req.param("organizerId"),
    getEventId: (c) => c.req.param("eventId"),
  }),
  
  // 7. Finally, execute the handler
  ...updateEventHandler
);
```

## 🎯 Permission Resolution Strategy

### Understanding Permission Inheritance

```typescript
// Example: How permissions are resolved for a user

// User has these role assignments:
// 1. "Manager" role at organizer level (applies to all events)
// 2. "Receptionist" role for specific event X

// Permission resolution for Event X:
// - Gets permissions from "Manager" role (organizer-level)
// - PLUS permissions from "Receptionist" role (event-level)
// - Result: Combined unique permissions from both roles

// Permission resolution for Event Y (different event):
// - Gets permissions from "Manager" role only (organizer-level)
// - No event-specific roles for Event Y
// - Result: Only "Manager" permissions
```

### Practical Permission Checking

```typescript
// In a handler where you need to check permissions programmatically
export const complexEventHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  async (c) => {
    const user = c.var.user;
    const { organizerId } = c.req.param();
    
    // Get all effective permissions for the user
    const permissions = await RBACService.getUserEffectivePermissions({
      userId: user.id,
      organizerId,
      // eventId: optional - if you want event-specific permissions
    });

    // Build response based on what user can do
    const response = {
      canViewEvents: permissions.includes("event:view"),
      canEditEvents: permissions.includes("event:edit"),
      canCheckinTickets: permissions.includes("ticket:checkin"),
      canViewFinances: permissions.includes("finance:view"),
      canViewAnalytics: permissions.includes("analytics:view"),
      availableActions: permissions,
    };

    return c.json(response);
  }
);
```

## 🏗️ Frontend Integration

### User Permissions Context

```typescript
// Frontend: Get user permissions for UI rendering
const fetchUserPermissions = async (organizerId: string, eventId?: string) => {
  const params = new URLSearchParams({
    userId: currentUser.id,
    organizerId,
    ...(eventId && { eventId }),
  });

  const response = await fetch(`/api/v1/organizer/team/user-permissions?${params}`);
  const data = await response.json();

  return data.effectivePermissions.map(p => p.permissionKey);
};

// Usage in React component
const EventDashboard = ({ organizerId, eventId }) => {
  const [permissions, setPermissions] = useState([]);

  useEffect(() => {
    fetchUserPermissions(organizerId, eventId)
      .then(setPermissions);
  }, [organizerId, eventId]);

  return (
    <div>
      {permissions.includes("event:view") && (
        <EventsList />
      )}
      
      {permissions.includes("event:edit") && (
        <CreateEventButton />
      )}
      
      {permissions.includes("finance:view") && (
        <FinancialReports />
      )}
      
      {permissions.includes("ticket:checkin") && (
        <CheckinScanner />
      )}
    </div>
  );
};
```

## 🐛 Error Handling & User Experience

### Custom Error Messages

```typescript
// Create user-friendly error messages
export function createPermissionMiddleware(permission: string, options: any) {
  return enforcePermissionMiddleware(permission, {
    ...options,
    onError: (requiredPermission: string) => {
      const friendlyMessages = {
        "event:view": "You need permission to view events.",
        "event:edit": "You need permission to edit events. Contact your organizer admin.",
        "finance:view": "You need permission to view financial data.",
        "ticket:checkin": "You need permission to check-in tickets.",
        "analytics:view": "You need permission to view analytics.",
      };

      return friendlyMessages[requiredPermission] || 
             `You don't have the required permission: ${requiredPermission}`;
    }
  });
}
```

### Graceful Degradation

```typescript
// Instead of blocking entirely, show limited data
export const getEventDetails = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  async (c) => {
    const user = c.var.user;
    const { organizerId, eventId } = c.req.param();

    // Get basic event data (always allowed)
    const event = await EventService.getById(eventId);

    // Check permissions for additional data
    const canViewFinances = await RBACService.userHasPermission({
      userId: user.id,
      organizerId,
      eventId,
      permissionKey: "finance:view",
    });

    const canViewAnalytics = await RBACService.userHasPermission({
      userId: user.id,
      organizerId,
      eventId,
      permissionKey: "analytics:view",
    });

    // Return data based on permissions
    return c.json({
      event: {
        ...event,
        // Only include financial data if user has permission
        ...(canViewFinances && { 
          revenue: event.revenue,
          ticketsSold: event.ticketsSold 
        }),
        // Only include analytics if user has permission
        ...(canViewAnalytics && { 
          analytics: event.analytics 
        }),
      },
      userPermissions: {
        canViewFinances,
        canViewAnalytics,
      }
    });
  }
);
```

## 🚀 Getting Started - Implementation Steps

### Step 1: Protect Core Endpoints

Start by protecting the most sensitive endpoints:

1. **Financial endpoints** - Add `enforceFinanceViewPermission`
2. **Event editing endpoints** - Add `enforceEventEditPermission`
3. **Analytics endpoints** - Add `enforceAnalyticsViewPermission`

### Step 2: Update Existing Routes

```bash
# Update these route files with permission middleware:
src/modules/event/event.routes.ts
src/modules/organizer/organizer.routes.ts
src/modules/ticket/ticket.routes.ts
```

### Step 3: Test with Different Roles

1. Create test users with different roles
2. Use the seed endpoint to create default roles
3. Assign different permissions and test access

### Step 4: Frontend Integration

1. Add permission checking to your frontend
2. Hide/show UI elements based on permissions
3. Handle permission errors gracefully

This integration approach ensures that your RBAC system provides real security while maintaining a good user experience!
