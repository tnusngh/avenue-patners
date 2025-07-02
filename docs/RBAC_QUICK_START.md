# 🔐 RBAC Integration - Step-by-Step Implementation Guide

## Quick Start: Protect Your Existing Endpoints

Here's how to add RBAC protection to your existing Avenue endpoints with minimal changes.

## 1. 📁 Update Your Event Routes

### Current File: `src/modules/event/event.routes.ts`

Add these imports at the top:
```typescript
import { 
  enforceEventViewPermission,
  enforceEventEditPermission,
  enforcePermissionMiddleware 
} from "@/middlewares/enforce-permission.middleware";
import { createPermissionChecker, PERMISSIONS } from "@/lib/permission-checker";
```

### Protect Existing Routes:

**Before (No Protection):**
```typescript
eventRoutes.post("/", ...postEventHandler);
```

**After (With RBAC Protection):**
```typescript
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
```

## 2. 🏢 Update Organizer Routes

### File: `src/modules/organizer/organizer.routes.ts`

**Add Financial Protection:**
```typescript
// Before
organizerRouter.get("/:organizerId/sales", ...getOrganizerSalesHandler);

// After
organizerRouter.get("/:organizerId/sales",
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  enforceSameOrganizer("params", "organizerId"),
  enforceFinanceViewPermission({
    getOrganizerId: (c) => c.req.param("organizerId"),
  }),
  ...getOrganizerSalesHandler
);
```

**Add Analytics Protection:**
```typescript
// Before
organizerRouter.post("/:organizerId/analytics/events", ...postOrganizerEventAnalytics);

// After
organizerRouter.post("/:organizerId/analytics/events",
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  enforceSameOrganizer("params", "organizerId"),
  enforceAnalyticsViewPermission({
    getOrganizerId: (c) => c.req.param("organizerId"),
  }),
  ...postOrganizerEventAnalytics
);
```

## 3. 🎫 Update Ticket Routes

### File: `src/modules/ticket/ticket.routes.ts`

**Protect Check-in Endpoints:**
```typescript
// Add this import
import { enforceTicketCheckinPermission } from "@/middlewares/enforce-permission.middleware";

// Before - if you have check-in endpoints
ticketRoutes.post("/checkin", ...postCheckinHandler);

// After
ticketRoutes.post("/checkin",
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  customZValidator("json", checkinSchema),
  enforceTicketCheckinPermission({
    getOrganizerId: (c) => c.req.valid("json").organizerId,
    getEventId: (c) => c.req.valid("json").eventId,
  }),
  ...postCheckinHandler
);
```

## 4. 💡 Smart Permission Checking in Handlers

### Example: Event Details with Conditional Data

```typescript
// File: src/modules/event/handlers/get-event-details.handler.ts

export const getEventDetailsHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  async (c) => {
    const eventId = c.req.param("eventId");
    const user = c.var.user;
    
    // Get basic event data (always allowed)
    const event = await EventService.getById(eventId);
    
    if (!event) {
      throw new HTTPException(404, {
        res: c.json({ message: "Event not found" }),
      });
    }

    // Create permission checker
    const permissionChecker = createPermissionChecker(user);
    
    // Build response based on user permissions
    const response: any = {
      event: {
        id: event.id,
        name: event.name,
        description: event.description,
        startDate: event.startDate,
        endDate: event.endDate,
      }
    };

    // Add financial data only if user has permission
    if (await permissionChecker.hasPermission(PERMISSIONS.FINANCE_VIEW, event.organizerId, eventId)) {
      response.finances = {
        revenue: event.revenue,
        ticketsSold: event.ticketsSold,
      };
    }

    // Add analytics only if user has permission  
    if (await permissionChecker.hasPermission(PERMISSIONS.ANALYTICS_VIEW, event.organizerId, eventId)) {
      response.analytics = {
        pageViews: event.pageViews,
        conversionRate: event.conversionRate,
      };
    }

    // Add edit capabilities info
    response.userCapabilities = {
      canEdit: await permissionChecker.hasPermission(PERMISSIONS.EVENT_EDIT, event.organizerId, eventId),
      canDelete: await permissionChecker.hasPermission(PERMISSIONS.EVENT_DELETE, event.organizerId, eventId),
      canViewFinances: await permissionChecker.hasPermission(PERMISSIONS.FINANCE_VIEW, event.organizerId, eventId),
    };

    return c.json(response);
  }
);
```

## 5. 🔧 Common Patterns & Helpers

### Pattern 1: Dynamic Organizer ID Resolution

For routes where organizerId isn't in the URL:

```typescript
// Create a helper middleware
const resolveOrganizerIdMiddleware = async (c: any, next: any) => {
  const slug = c.req.param("slug");
  const event = await EventService.getBySlug(slug);
  
  if (!event) {
    throw new HTTPException(404, { res: c.json({ message: "Event not found" }) });
  }
  
  c.set("event", event);
  c.set("organizerId", event.organizerId);
  await next();
};

// Use it in your routes
eventRoutes.patch("/:slug",
  getUserMiddleware,
  enforceAuthMiddleware,
  resolveOrganizerIdMiddleware,
  enforceEventEditPermission({
    getOrganizerId: (c) => c.get("organizerId"),
    getEventId: (c) => c.get("event").id,
  }),
  ...updateEventHandler
);
```

### Pattern 2: Multiple Permission Options

```typescript
// User needs EITHER event:edit OR event:delete permission
eventRoutes.delete("/:eventId",
  getUserMiddleware,
  enforceAuthMiddleware,
  enforcePermissionMiddleware([PERMISSIONS.EVENT_EDIT, PERMISSIONS.EVENT_DELETE], {
    getOrganizerId: (c) => c.req.header("x-organizer-id") || "",
    getEventId: (c) => c.req.param("eventId"),
  }),
  ...deleteEventHandler
);
```

### Pattern 3: Programmatic Permission Checks

```typescript
// Inside any handler
export const complexHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  async (c) => {
    const user = c.var.user;
    const { organizerId, action } = c.req.valid("json");
    
    const permissionChecker = createPermissionChecker(user);
    
    // Check permission based on action
    const permissionMap = {
      'view': PERMISSIONS.EVENT_VIEW,
      'edit': PERMISSIONS.EVENT_EDIT,
      'delete': PERMISSIONS.EVENT_DELETE,
    };
    
    const hasPermission = await permissionChecker.hasPermission(
      permissionMap[action],
      organizerId
    );
    
    if (!hasPermission) {
      throw new HTTPException(403, {
        res: c.json({ message: `No permission to ${action}` }),
      });
    }
    
    // Continue with your logic...
  }
);
```

## 6. 🎯 Frontend Integration

### Get User Permissions for UI

```typescript
// Frontend API call
const getUserPermissions = async (organizerId: string, eventId?: string) => {
  const params = new URLSearchParams({
    userId: currentUser.id,
    organizerId,
    ...(eventId && { eventId }),
  });

  const response = await fetch(`/api/v1/organizer/team/user-permissions?${params}`);
  return response.json();
};

// React component example
const EventDashboard = ({ organizerId, eventId }) => {
  const [permissions, setPermissions] = useState([]);

  useEffect(() => {
    getUserPermissions(organizerId, eventId)
      .then(data => setPermissions(data.effectivePermissions.map(p => p.permissionKey)));
  }, [organizerId, eventId]);

  return (
    <div>
      {permissions.includes('event:view') && <EventsList />}
      {permissions.includes('event:edit') && <CreateEventButton />}
      {permissions.includes('finance:view') && <FinancialReports />}
      {permissions.includes('ticket:checkin') && <CheckinScanner />}
    </div>
  );
};
```

## 7. 🚀 Implementation Checklist

### Phase 1: Protect Sensitive Endpoints (High Priority)
- [ ] Financial routes (`/sales`, `/payouts`, `/revenue`)
- [ ] Event editing routes (`POST /events`, `PATCH /events`)
- [ ] Analytics routes (`/analytics`)
- [ ] Team management routes (already protected)

### Phase 2: Add Conditional Data (Medium Priority)  
- [ ] Event details with conditional financial data
- [ ] Dashboard with permission-based sections
- [ ] User capability flags for frontend

### Phase 3: Frontend Integration (Medium Priority)
- [ ] Permission checking in React components
- [ ] Dynamic UI based on user roles
- [ ] Error handling for permission denied

### Phase 4: Advanced Features (Low Priority)
- [ ] Bulk operations with permission checks
- [ ] Temporary role assignments
- [ ] Advanced audit logging

## 8. 🧪 Testing Your Implementation

### Test with Different Roles

```bash
# 1. Create test roles
POST /api/v1/organizer/team/seed-default-roles?organizerId=YOUR_ORG_ID

# 2. Assign roles to test users
POST /api/v1/organizer/team/assign-roles
{
  "userId": "test-user-id",
  "organizerId": "your-org-id", 
  "roleIds": ["manager-role-id"]
}

# 3. Test protected endpoints with different users
GET /api/v1/organizer/ORG_ID/sales (should work for Manager)
GET /api/v1/organizer/ORG_ID/sales (should fail for Receptionist)
```

### Verify Permissions

```bash
# Check what permissions a user has
GET /api/v1/organizer/team/user-permissions?userId=USER_ID&organizerId=ORG_ID

# Check team members and their roles
GET /api/v1/organizer/team/members?organizerId=ORG_ID
```

## 🎉 You're Ready!

With these changes, your application will have:
- ✅ **Secure endpoints** - Users can only access what they're allowed to
- ✅ **Flexible permissions** - Easy to add new roles and permissions
- ✅ **Great UX** - Users see relevant data based on their role
- ✅ **Audit trail** - Track who did what and when
- ✅ **Future-proof** - Easy to extend as your platform grows

Start with protecting your most sensitive endpoints (financial data) and gradually add protection to other routes. The RBAC system is designed to be added incrementally without breaking existing functionality!
