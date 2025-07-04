# RBAC (Role-Based Access Control) Implementation

## Overview

This document describes the complete RBAC system implementation for the Avenue platform. The system provides a flexible, scalable permission middleware pattern that allows organizers to manage team members with fine-grained permissions across different events and organizational scopes.

## Key Features

- **Flexible Permission Guards**: No more individual middleware functions - use grouped, contextual permissions
- **Auto-Context Detection**: Smart extraction of organizerId/eventId from route parameters
- **Scalable Architecture**: Add new permissions without code changes
- **Hierarchical Permissions**: Permissions can be scoped to organizer level or specific events
- **Default Roles**: System provides default roles (Manager, Event Coordinator, Receptionist, Sales Analyst)
- **Custom Roles**: Organizers can create custom roles with specific permission sets
- **Audit Trail**: All role assignments and changes are tracked
- **Type Safety**: Full TypeScript support with autocomplete

## Architecture

### Database Schema

The RBAC system uses the following main tables:

1. **`organizer_roles`** - Stores role definitions for each organizer (renamed from event_roles)
2. **`organizer_role_permissions`** - Links roles to specific permissions (renamed from event_role_permissions)
3. **`event_members`** - Links users to roles (role assignments)
4. **`permissions`** - Global permission definitions

### Middleware Architecture

The RBAC system consists of three main middleware components that work together:

1. **`getUserMiddleware`** - Extracts user information from session/token
2. **`enforceAuthMiddleware`** - Ensures user is authenticated
3. **`enforcePermissionMiddleware`** - Checks specific permissions

The `PermissionGuards` and `Auth` utilities provide convenient wrappers around `enforcePermissionMiddleware` with smart defaults for context extraction.

#### Middleware Flow

```typescript
Request → getUserMiddleware → enforceAuthMiddleware → enforcePermissionMiddleware → Handler
         (extract user)    (check auth)           (check permissions)
```

#### Context Extraction

The permission middleware automatically extracts context from requests using these defaults:

```typescript
const defaultOptions = {
  getOrganizerId: (c) => c.req.param("organizerId") || c.req.query("organizerId"),
  getEventId: (c) => c.req.param("eventId") || c.req.query("eventId"),
};
```

You can override these with custom extractors:

```typescript
PermissionGuards.events.create({
  getOrganizerId: (c) => c.req.header("X-Organizer-ID"),
  getEventId: (c) => c.req.json().eventId,
});
```

#### Super Admin Bypass

Users with `UserRole.SUPER_ADMIN` automatically bypass all permission checks for system administration purposes.

### Permission System

#### Available Permissions (34 total)

**Event Management (14 permissions):**

- `events.read`, `events.create`, `events.update`, `events.delete`, `events.checkin`
- `events.categories.create`, `events.categories.update`, `events.categories.delete`
- `events.promos.create`, `events.promos.read`, `events.promos.update`
- `events.tickets.comp`

**Business Operations (17 permissions):**

- `sales.read`, `sales.refund`
- `analytics.read`, `analytics.export`
- `team.read`, `team.manage`
- `customers.read`, `customers.restrict`
- `payments.payouts`, `payments.refunds`, `payments.simulate`

**System Administration (2 permissions):**

- `admin.users`, `admin.system`

**File Management (1 permission):**

- `uploads.create`

### Default Roles

#### Manager

- **Description**: Full access to all event and organizer features
- **Permissions**: `events.create`, `events.read`, `events.update`, `events.delete`, `events.checkin`, `events.tickets.comp`, `events.promos.create`, `events.promos.read`, `events.promos.update`, `sales.read`, `sales.refund`, `analytics.read`, `analytics.export`, `team.read`, `team.manage`, `customers.read`, `customers.restrict`, `payments.payouts`

#### Event Coordinator

- **Description**: Can manage events and basic operations
- **Permissions**: `events.create`, `events.read`, `events.update`, `events.checkin`, `events.promos.create`, `events.promos.read`, `sales.read`, `analytics.read`, `customers.read`

#### Receptionist

- **Description**: Can view events and check in tickets
- **Permissions**: `events.read`, `events.checkin`, `customers.read`

#### Sales Analyst

- **Description**: Can view sales data and analytics
- **Permissions**: `events.read`, `sales.read`, `analytics.read`, `analytics.export`

## New Flexible Permission System

### Usage Patterns

The new system provides multiple ways to protect routes based on your needs:

#### 1. Simple Grouped Permissions

```typescript
import { PermissionGuards, Auth } from "@/middlewares/enforce-permission.middleware";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";

// Event management
eventRoutes.post(
  "/",
  enforceAuthMiddleware,
  PermissionGuards.events.create({
    getOrganizerId: (c) => c.req.query("organizerId"),
  }),
  ...handler,
);

eventRoutes.patch(
  "/:slug",
  PermissionGuards.events.update({
    getOrganizerId: (c) => c.req.query("organizerId"),
    getEventId: (c) => c.req.param("slug"),
  }),
  ...handler,
);

// Sales and analytics
salesRoutes.get("/", PermissionGuards.sales.read(), ...handler);
analyticsRoutes.get("/", PermissionGuards.analytics.read(), ...handler);
```

#### 2. Nested Permissions

```typescript
// Event sub-resources with custom context
eventRoutes.post(
  "/category",
  PermissionGuards.events.categories.create({
    getOrganizerId: (c) => c.req.query("organizerId") || "system",
  }),
  ...handler,
);

eventRoutes.patch(
  "/category/:id",
  PermissionGuards.events.categories.update({
    getOrganizerId: (c) => c.req.query("organizerId") || "system",
  }),
  ...handler,
);

eventRoutes.post("/promos", PermissionGuards.events.promos.create(), ...handler);
eventRoutes.get("/promos", PermissionGuards.events.promos.read(), ...handler);
eventRoutes.post("/comp-tickets", PermissionGuards.events.tickets.comp(), ...handler);
```

#### 3. Contextual Permissions (Auto-detects organizerId/eventId)

```typescript
// Automatically extracts organizerId and eventId from route params/query
eventRoutes.patch("/:organizerId/events/:eventId", Auth.contextual("events.update"), ...handler);

// Uses default parameter extraction (organizerId from params/query, eventId from params/query)
eventRoutes.delete("/:slug", Auth.contextual("events.delete"), ...handler);
```

#### 4. Multiple Permissions

```typescript
// User needs ANY of these permissions
dashboardRoutes.get(
  "/",
  Auth.requireAny(["sales.read", "analytics.read", "events.read"]),
  ...handler,
);
```

#### 5. Custom Permissions

```typescript
// For new features or specific use cases
newFeatureRoutes.post(
  "/",
  PermissionGuards.custom("new.feature.permission", {
    getOrganizerId: (c) => c.req.query("organizerId"),
  }),
  ...handler,
);

// Direct custom permission with specific context
specialRoutes.post(
  "/",
  PermissionGuards.custom(["permission1", "permission2"], {
    getOrganizerId: (c) => c.req.header("X-Organizer-Id"),
    getEventId: (c) => c.req.header("X-Event-Id"),
  }),
  ...handler,
);
```

#### 6. Context-Specific Permissions

```typescript
// Organization-level (no event context)
organizerRoutes.get("/settings", Auth.organization("organizer.settings"), ...handler);

// Event-specific with custom eventId extraction
eventRoutes.get(
  "/:eventId/tickets",
  Auth.event("events.tickets.read", (c) => c.req.param("eventId")),
  ...handler,
);

// Custom context extraction
analyticsRoutes.get(
  "/",
  PermissionGuards.analytics.read({
    getOrganizerId: (c) => c.req.query("organizerId"),
    getEventId: (c) => c.req.header("X-Event-ID"),
  }),
  ...handler,
);
```

### Complete Middleware Stack

```typescript
import { getUserMiddleware } from "@/middlewares/get-user.middleware";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";

// Typical protected route (middleware already includes getUserMiddleware)
eventRoutes.post(
  "/",
  enforceAuthMiddleware, // Ensure user is authenticated
  PermissionGuards.events.create({
    getOrganizerId: (c) => c.req.query("organizerId"),
  }),
  ...handler,
);

// Alternative: Use the complete RBAC middleware factory
import { createRBACMiddleware } from "@/middlewares/enforce-permission.middleware";

eventRoutes.post(
  "/",
  ...createRBACMiddleware("events.create", {
    getOrganizerId: (c) => c.req.query("organizerId"),
  }),
  ...handler,
);
```

### Real Examples from the Codebase

Here are actual examples from the current route implementations:

```typescript
// Event CRUD operations
eventRoutes.post(
  "/",
  enforceAuthMiddleware,
  PermissionGuards.events.create({
    getOrganizerId: (c) => c.req.query("organizerId") || "system",
  }),
  ...postEventHandler,
);

eventRoutes.patch(
  "/:slug",
  PermissionGuards.events.update({
    getOrganizerId: (c) => c.req.query("organizerId") || "system",
    getEventId: (c) => c.req.param("slug"),
  }),
  ...updateEventHandler,
);

// Organizer team management
organizerRoutes.post(
  "/team/assign-roles",
  PermissionGuards.team.manage({
    getOrganizerId: (c) => c.req.query("organizerId"),
  }),
  ...assignRolesHandler,
);

// Upload permissions
uploadRoutes.post("/", enforceAuthMiddleware, PermissionGuards.uploads.create(), ...uploadHandler);
```

## API Endpoints

All team management endpoints are under `/api/v1/organizer/team/` and require proper authentication and permissions.

### 1. User Assignment & Management

#### Assign Roles to User

The main API to assign a user under an organizer with specific roles.

```http
POST /api/v1/organizer/team/assign-roles
Content-Type: application/json

{
  "userId": "uuid-of-user-to-assign",
  "organizerId": "uuid-of-organizer",
  "roleIds": ["role-uuid-1", "role-uuid-2"],
  "eventId": "uuid-of-event" // Optional - for event-specific assignments
}
```

**Response:**

```json
{
  "message": "Roles assigned.",
  "assignments": [
    {
      "id": "assignment-uuid",
      "userId": "user-uuid",
      "organizerId": "organizer-uuid",
      "roleId": "role-uuid",
      "eventId": null,
      "isActive": true,
      "createdAt": "2025-07-03T..."
    }
  ]
}
```

#### Remove Role Assignment

```http
DELETE /api/v1/organizer/team/assign-roles
Content-Type: application/json

{
  "userId": "uuid",
  "organizerId": "uuid",
  "roleIds": ["uuid1", "uuid2"],
  "eventId": "uuid" // Optional
}
```

#### Remove Team Member Completely

```http
DELETE /api/v1/organizer/team/members/{userId}?organizerId={organizerId}&eventId={eventId}
```

#### List Team Members

```http
GET /api/v1/organizer/team/members?organizerId={organizerId}&eventId={eventId}
```

#### Get User's Roles

```http
GET /api/v1/organizer/team/user-roles?userId={userId}&organizerId={organizerId}&eventId={eventId}
```

#### Get User's Effective Permissions

```http
GET /api/v1/organizer/team/user-permissions?userId={userId}&organizerId={organizerId}&eventId={eventId}
```

### 2. Role Management

#### List All Roles for Organizer

```http
GET /api/v1/organizer/team/roles?organizerId={organizerId}
```

#### Create Custom Role

```http
POST /api/v1/organizer/team/roles
Content-Type: application/json

{
  "organizerId": "uuid",
  "name": "Custom Role Name",
  "description": "Role description",
  "permissionKeys": [
    "events.read",
    "events.create",
    "sales.read"
  ],
  "isDefault": false
}
```

#### Update Role

```http
PUT /api/v1/organizer/team/roles/{roleId}
Content-Type: application/json

{
  "name": "Updated Role Name",
  "description": "Updated description",
  "permissionKeys": [
    "events.read",
    "events.update",
    "events.checkin"
  ]
}
```

#### Delete Role

```http
DELETE /api/v1/organizer/team/roles/{roleId}
```

#### Get Role Details

```http
GET /api/v1/organizer/team/roles/{roleId}
```

### 3. System Information

#### List All Available Permissions

```http
GET /api/v1/organizer/team/permissions
```

**Response:**

```json
[
  {
    "key": "events.read",
    "label": "View Events"
  },
  {
    "key": "events.create",
    "label": "Create Events"
  }
  // ... all 34 permissions
]
```

#### Seed Default Roles for Organizer

```http
POST /api/v1/organizer/team/seed-default-roles
Content-Type: application/json

{
  "organizerId": "uuid"
}
```

#### Get Audit Log

```http
GET /api/v1/organizer/team/audit-log?organizerId={organizerId}&eventId={eventId}&limit=50&offset=0
```

## Typical Workflows

### 1. Setting up RBAC for a New Organizer

```bash
# 1. Seed global permissions (run once for entire system)
npm run permission-seeding

# 2. Seed default roles for organizer
curl -X POST /api/v1/organizer/team/seed-default-roles \
  -H "Content-Type: application/json" \
  -d '{"organizerId": "org-uuid"}'

# 3. Get available roles
curl /api/v1/organizer/team/roles?organizerId=org-uuid

# 4. Assign user to a role
curl -X POST /api/v1/organizer/team/assign-roles \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "user-uuid",
    "organizerId": "org-uuid",
    "roleIds": ["manager-role-uuid"]
  }'
```

### 2. Creating a Custom Role

```bash
# 1. Get available permissions
curl /api/v1/organizer/team/permissions

# 2. Create custom role
curl -X POST /api/v1/organizer/team/roles \
  -H "Content-Type: application/json" \
  -d '{
    "organizerId": "org-uuid",
    "name": "Event Staff",
    "description": "Can manage events but not finances",
    "permissionKeys": [
      "events.read",
      "events.update",
      "events.checkin",
      "customers.read"
    ]
  }'

# 3. Assign user to new role
curl -X POST /api/v1/organizer/team/assign-roles \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "user-uuid",
    "organizerId": "org-uuid",
    "roleIds": ["new-role-uuid"]
  }'
```

### 3. Event-Specific Assignments

```bash
# Assign user as receptionist for specific event only
curl -X POST /api/v1/organizer/team/assign-roles \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "user-uuid",
    "organizerId": "org-uuid",
    "roleIds": ["receptionist-role-uuid"],
    "eventId": "event-uuid"
  }'
```

## Permission Scope Behavior

### Organization-level vs Event-level Roles

- **Organization-level roles** (`eventId` is null): Apply to all events under the organizer
- **Event-level roles** (`eventId` is specified): Apply only to that specific event

When checking permissions, the system considers both organizer-level and event-level roles.

**Examples:**

```json
// Organization-level: User can manage all events
{
  "userId": "user-uuid",
  "organizerId": "org-uuid",
  "roleIds": ["manager-role-uuid"]
  // No eventId = access to all organizer resources
}

// Event-specific: User can only checkin for this event
{
  "userId": "user-uuid",
  "organizerId": "org-uuid",
  "roleIds": ["receptionist-role-uuid"],
  "eventId": "event-uuid"
}
```

## Service Layer & Programmatic Access

### RBAC Service

The `RBACService` provides programmatic access to permission checking:

```typescript
import { RBACService } from "@/db/services/rbac.service";

// Check if user has specific permission
const hasPermission = await RBACService.userHasPermission({
  userId: "uuid",
  organizerId: "uuid",
  eventId: "uuid", // optional
  permissionKey: "events.update",
});

// Check if user has any of multiple permissions
const hasAnyPermission = await RBACService.userHasAnyPermission({
  userId: "uuid",
  organizerId: "uuid",
  eventId: "uuid", // optional
  permissionKeys: ["events.read", "sales.read", "analytics.read"],
});

// Get all effective permissions for user
const permissions = await RBACService.getUserEffectivePermissions({
  userId: "uuid",
  organizerId: "uuid",
  eventId: "uuid", // optional
});

// Get all roles assigned to user
const roles = await RBACService.getUserRoles({
  userId: "uuid",
  organizerId: "uuid",
  eventId: "uuid", // optional
});
```

### Custom Permission Checking in Handlers

```typescript
import { PermissionGuards, Auth } from "@/middlewares/enforce-permission.middleware";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";

// Example: Dynamic permission checking in a handler
export const bulkActionHandler = factory.createHandlers(enforceAuthMiddleware, async (c) => {
  const { action, organizerId, eventId } = await c.req.json();
  const user = c.var.user;

  // Different actions require different permissions
  const requiredPermissions = {
    publish: ["events.update"],
    archive: ["events.delete"],
    duplicate: ["events.create", "events.read"],
    export: ["analytics.export"],
  };

  const hasPermission = await RBACService.userHasAnyPermission({
    userId: user.id,
    organizerId,
    eventId,
    permissionKeys: requiredPermissions[action],
  });

  if (!hasPermission) {
    return c.json({ error: "Insufficient permissions" }, 403);
  }

  // Proceed with action...
});

// Example: Using PermissionGuards for conditional logic
export const dashboardHandler = factory.createHandlers(enforceAuthMiddleware, async (c) => {
  const user = c.var.user;
  const organizerId = c.req.query("organizerId");

  // Check multiple permissions to determine what to show
  const canViewSales = await RBACService.userHasPermission({
    userId: user.id,
    organizerId,
    permissionKey: "sales.read",
  });

  const canViewAnalytics = await RBACService.userHasPermission({
    userId: user.id,
    organizerId,
    permissionKey: "analytics.read",
  });

  const canManageEvents = await RBACService.userHasPermission({
    userId: user.id,
    organizerId,
    permissionKey: "events.update",
  });

  return c.json({
    widgets: {
      sales: canViewSales ? await getSalesData() : null,
      analytics: canViewAnalytics ? await getAnalyticsData() : null,
      eventActions: canManageEvents ? await getEventActions() : null,
    },
  });
});
```

### Available Permission Groups

The current `PermissionGuards` implementation provides the following groups:

```typescript
// Event permissions
PermissionGuards.events.create(options?)
PermissionGuards.events.read(options?)
PermissionGuards.events.update(options?)
PermissionGuards.events.delete(options?)
PermissionGuards.events.checkin(options?)

// Event sub-resources
PermissionGuards.events.categories.create(options?)
PermissionGuards.events.categories.update(options?)
PermissionGuards.events.categories.delete(options?)
PermissionGuards.events.promos.create(options?)
PermissionGuards.events.promos.read(options?)
PermissionGuards.events.promos.update(options?)
PermissionGuards.events.tickets.comp(options?)

// Sales & Finance
PermissionGuards.sales.read(options?)
PermissionGuards.sales.refund(options?)

// Analytics
PermissionGuards.analytics.read(options?)
PermissionGuards.analytics.export(options?)

// Team management
PermissionGuards.team.read(options?)
PermissionGuards.team.manage(options?)

// Customer management
PermissionGuards.customers.read(options?)
PermissionGuards.customers.restrict(options?)

// Payment operations
PermissionGuards.payments.payouts(options?)
PermissionGuards.payments.refunds(options?)

// Admin operations
PermissionGuards.admin.users(options?)
PermissionGuards.admin.system(options?)

// File uploads
PermissionGuards.uploads.create(options?)

// Custom permissions
PermissionGuards.custom(permission, options?)
```

### Auth Helper Functions

```typescript
// Convenience functions for common patterns
Auth.requireAny(permissions, options?)    // User needs ANY of the permissions
Auth.requireAll(...permissions)          // User needs ALL permissions
Auth.contextual(permission)              // Auto-extract context from route
Auth.organization(permission)            // Organization-level only
Auth.event(permission, getEventId?)      // Event-specific permission
```

## Testing

The RBAC system can be tested using the built-in API endpoints and seeding scripts:

### Testing Setup

```bash
# 1. Run migrations to set up tables
npm run db:migrate

# 2. Seed global permissions
npm run permission-seeding

# 3. Seed default roles for testing
npm run role-seeding
```

### Manual Testing

```bash
# Test permission seeding
curl -X POST /api/v1/organizer/team/seed-default-roles \
  -H "Content-Type: application/json" \
  -d '{"organizerId": "test-org-uuid"}'

# Test role assignment
curl -X POST /api/v1/organizer/team/assign-roles \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "userId": "test-user-uuid",
    "organizerId": "test-org-uuid",
    "roleIds": ["manager-role-uuid"]
  }'

# Test permission checking
curl -X GET "/api/v1/events?organizerId=test-org-uuid" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

### Automated Testing

Run the comprehensive test suite (if available):

```bash
npm run test:rbac
```

### Testing Different Permission Levels

1. **Super Admin**: Should bypass all checks
2. **Manager**: Should have full access to organizer resources
3. **Event Coordinator**: Should have limited event management access
4. **Receptionist**: Should only be able to view and check in
5. **Sales Analyst**: Should only access sales and analytics data

## Security Considerations

1. **Super Admin Bypass**: Users with `SUPER_ADMIN` role bypass all permission checks
2. **Soft Deletion**: Roles and assignments are soft-deleted to maintain audit trail
3. **Permission Validation**: All permission keys are validated against the global permissions list
4. **Scope Isolation**: Users can only manage roles within their assigned organizer scope

## Migration & Setup

### Initial Setup

1. **Run database migrations** to create RBAC tables:

   ```bash
   npm run db:migrate
   ```

2. **Seed global permissions** (run once for the entire system):

   ```bash
   npm run permission-seeding
   ```

3. **Seed default roles** (run once for the entire system):

   ```bash
   npm run role-seeding
   ```

4. **For each organizer**, default roles will be automatically available, or you can manually seed them:

   ```http
   POST /api/v1/organizer/team/seed-default-roles
   Content-Type: application/json

   {
     "organizerId": "organizer-uuid"
   }
   ```

### Migration from Old System

If migrating from the old RBAC system:

1. **Database schema changes**: Tables `event_roles` and `event_role_permissions` have been renamed to `organizer_roles` and `organizer_role_permissions`

2. **Permission key updates**: All permissions now use dot notation (e.g., `events.create` instead of `EVENT_CREATE`)

3. **Middleware updates**: Replace old `enforcePermissionMiddleware` calls with new `PermissionGuards` patterns

4. **Handler updates**: Update any direct permission checks to use the new `RBACService` methods

### Adding New Permissions

1. **Add permission** to `src/constants/permissions.ts`:

   ```typescript
   { key: "new.feature.permission", label: "New Feature Access" }
   ```

2. **Run permission seeding** to update the database:

   ```bash
   npm run permission-seeding
   ```

3. **Update default roles** if needed in `src/constants/default-roles.ts`

4. **Add to PermissionGuards** if it's a commonly used permission:
   ```typescript
   // In enforce-permission.middleware.ts
   newFeature: {
     access: (options?: any) => requirePermission("new.feature.permission", options),
   }
   ```

### Rollback Strategy

If you need to rollback changes:

1. **Database rollback**: Use Drizzle's migration rollback features
2. **Code rollback**: Revert to previous middleware patterns
3. **Permission cleanup**: Remove unused permissions from the database

## Performance Considerations

- Indexes are created on frequently queried columns
- Permission resolution uses JOIN queries for efficiency
- Caching can be added at the service layer for high-traffic scenarios
- Pagination is supported for large team/audit queries

## Future Enhancements

- **Role Templates**: Pre-defined role templates for common use cases
- **Time-based Permissions**: Temporary role assignments
- **IP/Location Restrictions**: Geographic or network-based access control
- **Permission Groups**: Logical grouping of related permissions
- **Role Inheritance**: Hierarchical role structures

## Troubleshooting

### Common Issues

#### 1. "Permission denied" errors

- **Check user authentication**: Ensure `enforceAuthMiddleware` is applied before permission checks
- **Verify organizerId**: Confirm the organizerId is correctly extracted from the request
- **Check role assignments**: Verify the user has been assigned appropriate roles
- **Debug context extraction**: Log the organizerId/eventId being extracted in middleware

#### 2. Context extraction issues

```typescript
// Debug context extraction
PermissionGuards.events.create({
  getOrganizerId: (c) => {
    const orgId = c.req.query("organizerId");
    console.log("Extracted organizerId:", orgId); // Debug log
    return orgId;
  },
});
```

#### 3. Missing permissions

- **Run permission seeding**: `npm run permission-seeding`
- **Check permission keys**: Ensure permission keys match exactly (case-sensitive)
- **Verify role assignments**: Check that roles include the required permissions

#### 4. Super admin bypass not working

- Ensure user role is set to `UserRole.SUPER_ADMIN` in the database
- Check that the user object is properly loaded in the middleware

### Debug Tools

#### Check user permissions

```bash
curl -X GET "/api/v1/organizer/team/user-permissions?userId=UUID&organizerId=UUID" \
  -H "Authorization: Bearer TOKEN"
```

#### Check user roles

```bash
curl -X GET "/api/v1/organizer/team/user-roles?userId=UUID&organizerId=UUID" \
  -H "Authorization: Bearer TOKEN"
```

#### List all permissions

```bash
curl -X GET "/api/v1/organizer/team/permissions" \
  -H "Authorization: Bearer TOKEN"
```

### Performance Issues

#### Optimize permission checks

- Consider caching user permissions for frequently accessed routes
- Use `userHasAnyPermission` instead of multiple `userHasPermission` calls
- Add database indexes on frequently queried columns

#### Database optimization

```sql
-- Useful indexes for RBAC queries
CREATE INDEX IF NOT EXISTS idx_event_members_user_organizer
ON event_members(user_id, organizer_id);

CREATE INDEX IF NOT EXISTS idx_event_members_organizer_event
ON event_members(organizer_id, event_id);

CREATE INDEX IF NOT EXISTS idx_organizer_roles_organizer
ON organizer_roles(organizer_id);
```

### Debugging Checklist

When permission checks fail, verify:

1. ✅ User is authenticated (`c.var.user` exists)
2. ✅ OrganizerId is correctly extracted from request
3. ✅ EventId is correctly extracted (if needed)
4. ✅ Permission key exists in the permissions table
5. ✅ User has roles assigned for the organizer
6. ✅ Role includes the required permission
7. ✅ Role assignment is active (`isActive: true`)
8. ✅ Middleware is applied in correct order

### Logging

Enable detailed logging for RBAC operations:

```typescript
// In your environment configuration
LOG_LEVEL = debug;

// Logs will include:
// - Permission check requests
// - Context extraction results
// - Permission resolution details
// - Performance metrics
```
