# RBAC (Role-Based Access Control) Implementation

## Overview

This document describes the complete RBAC system implementation for the Avenue platform. The system allows organizers to manage team members with fine-grained permissions across different events and organizational scopes.

## Architecture

### Database Schema

The RBAC system uses the following main tables:

1. **`event_roles`** - Stores role definitions for each organizer
2. **`event_role_permissions`** - Links roles to specific permissions
3. **`event_members`** - Links users to roles (role assignments)
4. **`permissions`** - Global permission definitions

### Key Features

- **Hierarchical Permissions**: Permissions can be scoped to organizer level or specific events
- **Default Roles**: System provides default roles (Manager, Receptionist) that can be seeded
- **Custom Roles**: Organizers can create custom roles with specific permission sets
- **Audit Trail**: All role assignments and changes are tracked
- **Permission Resolution**: Users can have multiple roles, permissions are aggregated

## API Endpoints

### 1. Roles Management

#### List All Roles

```http
GET /organizer/team/roles?organizerId={organizerId}
```

#### Create Role

```http
POST /organizer/team/roles
Content-Type: application/json

{
  "organizerId": "uuid",
  "name": "string",
  "description": "string",
  "permissionKeys": ["event:view", "event:edit"],
  "isDefault": false
}
```

#### Update Role

```http
PUT /organizer/team/roles/{roleId}
Content-Type: application/json

{
  "name": "string",
  "description": "string",
  "permissionKeys": ["event:view", "event:edit", "ticket:checkin"]
}
```

#### Delete Role

```http
DELETE /organizer/team/roles/{roleId}
```

#### Get Role Details

```http
GET /organizer/team/roles/{roleId}
```

### 2. Permissions Management

#### List All Permissions

```http
GET /organizer/team/permissions
```

### 3. Role Assignment

#### Assign Roles to User

```http
POST /organizer/team/assign-roles
Content-Type: application/json

{
  "userId": "uuid",
  "organizerId": "uuid",
  "roleIds": ["uuid1", "uuid2"],
  "eventId": "uuid" // optional - if omitted, applies to organizer level
}
```

#### Remove Role Assignment

```http
DELETE /organizer/team/assign-roles
Content-Type: application/json

{
  "userId": "uuid",
  "organizerId": "uuid",
  "roleIds": ["uuid1", "uuid2"],
  "eventId": "uuid" // optional
}
```

#### List User Roles

```http
GET /organizer/team/user-roles?userId={userId}&organizerId={organizerId}&eventId={eventId}
```

### 4. Team Member Management

#### List Team Members

```http
GET /organizer/team/members?organizerId={organizerId}&eventId={eventId}
```

#### Remove Team Member

```http
DELETE /organizer/team/members/{userId}?organizerId={organizerId}&eventId={eventId}
```

### 5. Permission Resolution

#### Get User Effective Permissions

```http
GET /organizer/team/user-permissions?userId={userId}&organizerId={organizerId}&eventId={eventId}
```

### 6. Audit & Utilities

#### Get Audit Log

```http
GET /organizer/team/audit-log?organizerId={organizerId}&eventId={eventId}&limit=50&offset=0
```

#### Seed Default Roles

```http
POST /organizer/team/seed-default-roles?organizerId={organizerId}
```

## Permission System

### Available Permissions

The system currently supports these permissions:

- `event:view` - View events
- `event:edit` - Edit events
- `ticket:checkin` - Check-in tickets
- `finance:view` - View financial data
- `analytics:view` - View analytics

### Default Roles

#### Manager

- **Description**: Full access to all event and organizer features
- **Permissions**: `event:view`, `event:edit`, `ticket:checkin`, `finance:view`, `analytics:view`

#### Receptionist

- **Description**: Can view events and check in tickets
- **Permissions**: `event:view`, `ticket:checkin`

## Permission Enforcement

### Using the Permission Middleware

The system provides a middleware for enforcing permissions on routes:

```typescript
import { enforcePermissionMiddleware } from "@/middlewares/enforce-permission.middleware";

// Single permission
app.get(
  "/events",
  enforcePermissionMiddleware("event:view", {
    getOrganizerId: (c) => c.req.param("organizerId"),
    getEventId: (c) => c.req.param("eventId"), // optional
  }),
  handler,
);

// Multiple permissions (user needs ANY of these)
app.post(
  "/events",
  enforcePermissionMiddleware(["event:edit", "event:create"], {
    getOrganizerId: (c) => c.req.param("organizerId"),
  }),
  handler,
);
```

### Helper Middlewares

Pre-configured middlewares for common permissions:

```typescript
import {
  enforceEventViewPermission,
  enforceEventEditPermission,
  enforceTicketCheckinPermission,
  enforceFinanceViewPermission,
  enforceAnalyticsViewPermission,
} from "@/middlewares/enforce-permission.middleware";
```

## Service Layer

### RBAC Service

The `RBACService` provides programmatic access to permission checking:

```typescript
import { RBACService } from "@/db/services/rbac.service";

// Check if user has specific permission
const hasPermission = await RBACService.userHasPermission({
  userId: "uuid",
  organizerId: "uuid",
  eventId: "uuid", // optional
  permissionKey: "event:edit",
});

// Get all effective permissions
const permissions = await RBACService.getUserEffectivePermissions({
  userId: "uuid",
  organizerId: "uuid",
  eventId: "uuid", // optional
});

// Check if user is team member
const isTeamMember = await RBACService.isTeamMember({
  userId: "uuid",
  organizerId: "uuid",
  eventId: "uuid", // optional
});
```

## Scope Behavior

### Organizer-level vs Event-level Roles

- **Organizer-level roles** (`eventId` is null): Apply to all events under the organizer
- **Event-level roles** (`eventId` is specified): Apply only to that specific event

When checking permissions, the system considers both organizer-level and event-level roles.

## Testing

A comprehensive test suite is available in `src/tests/rbac.test.ts` with:

- API endpoint tests
- Permission validation scenarios
- Edge case handling
- Performance benchmarks

Run tests with:

```bash
npm run test:rbac
```

## Security Considerations

1. **Super Admin Bypass**: Users with `SUPER_ADMIN` role bypass all permission checks
2. **Soft Deletion**: Roles and assignments are soft-deleted to maintain audit trail
3. **Permission Validation**: All permission keys are validated against the global permissions list
4. **Scope Isolation**: Users can only manage roles within their assigned organizer scope

## Migration & Setup

### Initial Setup

1. Run database migrations to create RBAC tables
2. Seed global permissions:
   ```bash
   npm run seed:permissions
   ```
3. For each organizer, seed default roles:
   ```http
   POST /organizer/team/seed-default-roles?organizerId={id}
   ```

### Adding New Permissions

1. Add permission to `src/constants/permissions.ts`
2. Run migration to update `permissions` table
3. Update default roles if needed in `src/constants/default-roles.ts`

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
