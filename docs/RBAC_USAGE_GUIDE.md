# RBAC Usage Guide: How to Restrict Access in Your Application

This guide provides practical examples of how to use the RBAC system to restrict user access to actions and endpoints in your Avenue platform.

## Table of Contents

1. [Quick Start](#quick-start)
2. [Protecting API Endpoints](#protecting-api-endpoints)
3. [Dynamic Permission Checks](#dynamic-permission-checks)
4. [Frontend Integration](#frontend-integration)
5. [Common Use Cases](#common-use-cases)
6. [Best Practices](#best-practices)

## Quick Start

### 1. Basic Route Protection

```typescript
import { Hono } from "hono";
import { enforcePermissionMiddleware } from "@/middlewares/enforce-permission.middleware";

const router = new Hono();

// Protect a route with a single permission
router.get("/events/:eventId/analytics",
  // Your existing middlewares...
  enforcePermissionMiddleware("analytics:view", {
    getOrganizerId: (c) => c.req.param("organizerId"),
    getEventId: (c) => c.req.param("eventId"),
  }),
  async (c) => {
    // This code only runs if user has analytics:view permission
    return c.json({ analytics: "data" });
  }
);
```

### 2. Multiple Permissions (OR Logic)

```typescript
// User needs ANY of these permissions
router.put("/events/:eventId",
  enforcePermissionMiddleware(["event:edit", "event:manage"], {
    getOrganizerId: (c) => c.req.param("organizerId"),
    getEventId: (c) => c.req.param("eventId"),
  }),
  async (c) => {
    // User has either event:edit OR event:manage permission
    return c.json({ message: "Event updated" });
  }
);
```

## Protecting API Endpoints

### Method 1: Using Middleware (Recommended)

```typescript
import { 
  enforceEventViewPermission,
  enforceEventEditPermission,
  enforceTicketCheckinPermission 
} from "@/middlewares/enforce-permission.middleware";

const eventRoutes = new Hono();

// View events (requires event:view permission)
eventRoutes.get("/organizer/:organizerId/events",
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceEventViewPermission({
    getOrganizerId: (c) => c.req.param("organizerId"),
  }),
  async (c) => {
    // Handler code here
  }
);

// Edit event (requires event:edit permission)
eventRoutes.put("/organizer/:organizerId/events/:eventId",
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceEventEditPermission({
    getOrganizerId: (c) => c.req.param("organizerId"),
    getEventId: (c) => c.req.param("eventId"),
  }),
  async (c) => {
    // Handler code here
  }
);

// Check-in tickets (requires ticket:checkin permission)
eventRoutes.post("/organizer/:organizerId/events/:eventId/checkin",
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceTicketCheckinPermission({
    getOrganizerId: (c) => c.req.param("organizerId"),
    getEventId: (c) => c.req.param("eventId"),
  }),
  async (c) => {
    // Handler code here
  }
);
```

### Method 2: Inline Permission Checks

```typescript
import { requirePermission } from "@/lib/rbac-helpers";

eventRoutes.delete("/organizer/:organizerId/events/:eventId",
  getUserMiddleware,
  enforceAuthMiddleware,
  async (c) => {
    // Check permission inside the handler
    await requirePermission(c, "event:delete", {
      getOrganizerId: (c) => c.req.param("organizerId"),
      getEventId: (c) => c.req.param("eventId"),
    });

    // Continue with deletion logic
    const eventId = c.req.param("eventId");
    // ... deletion code
    
    return c.json({ message: "Event deleted successfully" });
  }
);
```

## Dynamic Permission Checks

### Conditional Logic Based on Permissions

```typescript
import { createPermissionChecker } from "@/lib/permission-checker";

eventRoutes.get("/organizer/:organizerId/dashboard",
  getUserMiddleware,
  enforceAuthMiddleware,
  async (c) => {
    const user = c.var.user;
    const organizerId = c.req.param("organizerId");
    const permissionChecker = createPermissionChecker(user);

    // Build response based on user permissions
    const response: any = {
      events: [],
      canCreateEvents: false,
      canViewAnalytics: false,
      canManageTeam: false,
    };

    // Check what the user can see
    if (await permissionChecker.hasPermission("event:view", organizerId)) {
      response.events = await getEventsForOrganizer(organizerId);
    }

    if (await permissionChecker.hasPermission("event:create", organizerId)) {
      response.canCreateEvents = true;
    }

    if (await permissionChecker.hasPermission("analytics:view", organizerId)) {
      response.canViewAnalytics = true;
      response.analytics = await getAnalyticsData(organizerId);
    }

    if (await permissionChecker.hasPermission("team:manage", organizerId)) {
      response.canManageTeam = true;
      response.teamMembers = await getTeamMembers(organizerId);
    }

    return c.json(response);
  }
);
```

### Permission-Aware Data Filtering

```typescript
eventRoutes.get("/organizer/:organizerId/events",
  getUserMiddleware,
  enforceAuthMiddleware,
  async (c) => {
    const user = c.var.user;
    const organizerId = c.req.param("organizerId");
    const permissionChecker = createPermissionChecker(user);

    // Get all events
    const events = await getEventsForOrganizer(organizerId);

    // Filter events based on permissions
    const filteredEvents = [];
    
    for (const event of events) {
      const eventData: any = {
        id: event.id,
        title: event.title,
        slug: event.slug,
        // Basic info everyone with event:view can see
      };

      // Add financial data only if user has finance:view permission
      if (await permissionChecker.hasPermission("finance:view", organizerId, event.id)) {
        eventData.revenue = event.revenue;
        eventData.ticketsSold = event.ticketsSold;
      }

      // Add analytics only if user has analytics:view permission
      if (await permissionChecker.hasPermission("analytics:view", organizerId, event.id)) {
        eventData.analytics = await getEventAnalytics(event.id);
      }

      filteredEvents.push(eventData);
    }

    return c.json({ events: filteredEvents });
  }
);
```

## Frontend Integration

### 1. Getting User Permissions

```typescript
// Frontend API call to get current user's permissions
const getUserPermissions = async (organizerId: string, eventId?: string) => {
  const response = await fetch(`/api/v1/organizer/team/user-permissions?organizerId=${organizerId}&eventId=${eventId || ''}`, {
    headers: {
      'Authorization': `Bearer ${authToken}`,
    },
  });
  
  const data = await response.json();
  return data.permissions; // Array of permission strings
};
```

### 2. Permission-Based UI Components

```jsx
// React component example
import { useState, useEffect } from 'react';

const EventDashboard = ({ organizerId, eventId }) => {
  const [permissions, setPermissions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadPermissions = async () => {
      try {
        const userPermissions = await getUserPermissions(organizerId, eventId);
        setPermissions(userPermissions);
      } catch (error) {
        console.error('Failed to load permissions:', error);
      } finally {
        setLoading(false);
      }
    };

    loadPermissions();
  }, [organizerId, eventId]);

  const hasPermission = (permission) => permissions.includes(permission);

  if (loading) return <div>Loading...</div>;

  return (
    <div>
      <h1>Event Dashboard</h1>
      
      {/* Show analytics only if user has permission */}
      {hasPermission('analytics:view') && (
        <AnalyticsSection eventId={eventId} />
      )}
      
      {/* Show financial data only if user has permission */}
      {hasPermission('finance:view') && (
        <FinancialSection eventId={eventId} />
      )}
      
      {/* Show edit button only if user can edit */}
      {hasPermission('event:edit') && (
        <button onClick={() => navigateToEdit()}>
          Edit Event
        </button>
      )}
      
      {/* Show team management only if user has permission */}
      {hasPermission('team:manage') && (
        <TeamManagementSection organizerId={organizerId} />
      )}
    </div>
  );
};
```

### 3. Route Protection in Frontend

```jsx
// Protected route component
const ProtectedRoute = ({ children, requiredPermission, organizerId, eventId }) => {
  const [hasAccess, setHasAccess] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const checkAccess = async () => {
      try {
        const permissions = await getUserPermissions(organizerId, eventId);
        setHasAccess(permissions.includes(requiredPermission));
      } catch (error) {
        setHasAccess(false);
      } finally {
        setLoading(false);
      }
    };

    checkAccess();
  }, [requiredPermission, organizerId, eventId]);

  if (loading) return <div>Loading...</div>;
  
  if (!hasAccess) {
    return (
      <div>
        <h2>Access Denied</h2>
        <p>You don't have permission to view this page.</p>
      </div>
    );
  }

  return children;
};

// Usage
<ProtectedRoute 
  requiredPermission="analytics:view" 
  organizerId={organizerId}
  eventId={eventId}
>
  <AnalyticsPage />
</ProtectedRoute>
```

## Common Use Cases

### 1. Event Management Workflow

```typescript
// Different permission levels for event management
const eventManagementRoutes = new Hono();

// Anyone with event:view can see events
eventManagementRoutes.get("/events",
  enforcePermissionMiddleware("event:view", {
    getOrganizerId: (c) => c.req.param("organizerId"),
  }),
  getEventsHandler
);

// Only event:create can create new events
eventManagementRoutes.post("/events",
  enforcePermissionMiddleware("event:create", {
    getOrganizerId: (c) => c.req.param("organizerId"),
  }),
  createEventHandler
);

// event:edit or event:manage can edit events
eventManagementRoutes.put("/events/:eventId",
  enforcePermissionMiddleware(["event:edit", "event:manage"], {
    getOrganizerId: (c) => c.req.param("organizerId"),
    getEventId: (c) => c.req.param("eventId"),
  }),
  updateEventHandler
);

// Only event:delete can delete events
eventManagementRoutes.delete("/events/:eventId",
  enforcePermissionMiddleware("event:delete", {
    getOrganizerId: (c) => c.req.param("organizerId"),
    getEventId: (c) => c.req.param("eventId"),
  }),
  deleteEventHandler
);
```

### 2. Financial Data Access

```typescript
// Restrict financial data access
const financeRoutes = new Hono();

financeRoutes.get("/organizer/:organizerId/revenue",
  getUserMiddleware,
  enforceAuthMiddleware,
  enforcePermissionMiddleware("finance:view", {
    getOrganizerId: (c) => c.req.param("organizerId"),
  }),
  async (c) => {
    // Only users with finance:view permission can see revenue data
    const revenue = await calculateRevenue(c.req.param("organizerId"));
    return c.json({ revenue });
  }
);

financeRoutes.post("/organizer/:organizerId/payouts",
  getUserMiddleware,
  enforceAuthMiddleware,
  enforcePermissionMiddleware("finance:manage", {
    getOrganizerId: (c) => c.req.param("organizerId"),
  }),
  async (c) => {
    // Only users with finance:manage can initiate payouts
    await initiatePayouts(c.req.param("organizerId"));
    return c.json({ success: true });
  }
);
```

### 3. Team Management

```typescript
// Team management with different permission levels
const teamRoutes = new Hono();

// View team members (requires team:view)
teamRoutes.get("/organizer/:organizerId/team",
  enforcePermissionMiddleware("team:view", {
    getOrganizerId: (c) => c.req.param("organizerId"),
  }),
  getTeamMembersHandler
);

// Add team members (requires team:manage)
teamRoutes.post("/organizer/:organizerId/team",
  enforcePermissionMiddleware("team:manage", {
    getOrganizerId: (c) => c.req.param("organizerId"),
  }),
  addTeamMemberHandler
);

// Remove team members (requires team:manage)
teamRoutes.delete("/organizer/:organizerId/team/:userId",
  enforcePermissionMiddleware("team:manage", {
    getOrganizerId: (c) => c.req.param("organizerId"),
  }),
  removeTeamMemberHandler
);
```

## Best Practices

### 1. Always Check Permissions at Multiple Levels

```typescript
// ✅ Good: Defense in depth
eventRoutes.put("/events/:eventId",
  // 1. Middleware-level check
  enforcePermissionMiddleware("event:edit", {
    getOrganizerId: (c) => c.req.param("organizerId"),
    getEventId: (c) => c.req.param("eventId"),
  }),
  async (c) => {
    // 2. Additional checks inside handler if needed
    const user = c.var.user;
    const eventId = c.req.param("eventId");
    
    // Example: Additional business logic check
    const event = await getEventById(eventId);
    if (event.status === 'published' && !await hasPermission(user, "event:publish", organizerId)) {
      throw new HTTPException(403, { 
        res: c.json({ message: "Cannot edit published events without publish permission" })
      });
    }
    
    // Continue with update logic...
  }
);
```

### 2. Fail Securely

```typescript
// ✅ Good: Explicit permission checks with secure defaults
const getEventData = async (c) => {
  const user = c.var.user;
  const organizerId = c.req.param("organizerId");
  const eventId = c.req.param("eventId");
  
  // Start with basic data
  const eventData = {
    id: eventId,
    title: event.title,
    description: event.description,
  };

  // Add sensitive data only if explicitly permitted
  try {
    if (await hasPermission(user, "finance:view", organizerId, eventId)) {
      eventData.financialData = await getFinancialData(eventId);
    }
  } catch (error) {
    // Log error but don't expose sensitive data
    logger.warn("Failed to check finance permission", { error, userId: user.id });
  }

  return eventData;
};
```

### 3. Use Descriptive Permission Names

```typescript
// ✅ Good: Clear, descriptive permission names
const PERMISSIONS = {
  // Event permissions
  EVENT_VIEW: "event:view",
  EVENT_CREATE: "event:create", 
  EVENT_EDIT: "event:edit",
  EVENT_DELETE: "event:delete",
  EVENT_PUBLISH: "event:publish",
  
  // Financial permissions
  FINANCE_VIEW: "finance:view",
  FINANCE_MANAGE: "finance:manage",
  FINANCE_EXPORT: "finance:export",
  
  // Team permissions
  TEAM_VIEW: "team:view",
  TEAM_MANAGE: "team:manage",
  TEAM_INVITE: "team:invite",
  
  // Analytics permissions
  ANALYTICS_VIEW: "analytics:view",
  ANALYTICS_EXPORT: "analytics:export",
};
```

### 4. Log Permission Checks

```typescript
// ✅ Good: Log important permission decisions
const checkEventAccess = async (user, organizerId, eventId, action) => {
  const hasAccess = await hasPermission(user, `event:${action}`, organizerId, eventId);
  
  logger.info("Permission check", {
    userId: user.id,
    organizerId,
    eventId,
    action,
    granted: hasAccess,
    timestamp: new Date().toISOString(),
  });
  
  return hasAccess;
};
```

### 5. Handle Permission Errors Gracefully

```typescript
// ✅ Good: User-friendly error messages
const handlePermissionError = (permission: string, context?: any) => {
  const friendlyMessages = {
    "event:view": "You don't have permission to view events for this organizer.",
    "event:edit": "You don't have permission to edit this event.",
    "finance:view": "You don't have permission to view financial data.",
    "team:manage": "You don't have permission to manage team members.",
  };

  const message = friendlyMessages[permission] || "You don't have the required permissions.";
  
  return new HTTPException(403, {
    res: Response.json({
      message,
      code: "INSUFFICIENT_PERMISSIONS",
      requiredPermission: permission,
      context,
    }),
  });
};
```

This guide provides comprehensive examples of how to use the RBAC system to restrict access in your Avenue platform. The key is to implement permission checks at multiple levels (middleware, handler, and frontend) while maintaining a user-friendly experience.
