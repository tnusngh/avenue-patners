# New Flexible RBAC Permission System

## 🚀 Overview

Instead of creating individual helper functions for every permission, we now have a flexible, scalable system that can handle any permission dynamically.

## 📖 Usage Examples

### 1. **Simple Permission Check (Auto-detects context)**

```typescript
// Auto-detects organizerId and eventId from route params/query
eventRoutes.post("/", Auth.contextual("events.create"), ...postEventHandler);
eventRoutes.get("/:id", Auth.contextual("events.read"), ...getEventHandler);
```

### 2. **Grouped Permission Guards**

```typescript
// Clean, organized by domain
eventRoutes.post("/", PermissionGuards.events.create(), ...postEventHandler);
eventRoutes.get("/sales", PermissionGuards.sales.read(), ...getSalesHandler);
eventRoutes.get("/analytics", PermissionGuards.analytics.read(), ...getAnalyticsHandler);
```

### 3. **Multiple Permissions (ANY)**

```typescript
// User needs ANY of these permissions
organizerRouter.get(
  "/dashboard",
  Auth.requireAny(["analytics.read", "sales.read", "events.read"]),
  ...getDashboardHandler,
);
```

### 4. **Multiple Permissions (ALL)**

```typescript
// User needs ALL of these permissions
organizerRouter.delete(
  "/events/:id",
  ...Auth.requireAll("events.delete", "events.manage"),
  ...deleteEventHandler,
);
```

### 5. **Custom Permission**

```typescript
// For new permissions not in predefined groups
adminRouter.post(
  "/special-action",
  PermissionGuards.custom("special.action"),
  ...specialActionHandler,
);
```

### 6. **Context-Specific Permissions**

```typescript
// Organization-level (no event context)
organizerRouter.get(
  "/settings",
  Auth.organization("organizer.settings.read"),
  ...getSettingsHandler,
);

// Event-specific
organizerRouter.get(
  "/events/:eventId/tickets",
  Auth.event("events.tickets.read"),
  ...getTicketsHandler,
);
```

### 7. **Custom Context Extractors**

```typescript
// Custom way to extract organizerId/eventId
eventRoutes.patch(
  "/:slug",
  requirePermission("events.update", {
    getOrganizerId: (c) => c.req.header("X-Organizer-Id"),
    getEventId: (c) => c.req.param("slug"),
  }),
  ...updateEventHandler,
);
```

## 🔧 **Migration Examples**

### Old Way (Not Scalable):

```typescript
// Had to create individual functions for each permission
export function enforceEventViewPermission(options) { ... }
export function enforceEventEditPermission(options) { ... }
export function enforceTicketCheckinPermission(options) { ... }
// ... 50+ more functions
```

### New Way (Scalable):

```typescript
// One flexible system handles everything
PermissionGuards.events.read();
PermissionGuards.events.update();
PermissionGuards.events.checkin();
Auth.contextual("any.new.permission");
```

## 📋 **Available Permission Guards**

- **`PermissionGuards.events.*`** - Event management
- **`PermissionGuards.sales.*`** - Sales & finance
- **`PermissionGuards.analytics.*`** - Analytics & reporting
- **`PermissionGuards.team.*`** - Team management
- **`PermissionGuards.customers.*`** - Customer management
- **`PermissionGuards.payments.*`** - Payment operations
- **`PermissionGuards.admin.*`** - Admin operations
- **`PermissionGuards.custom(permission)`** - Any custom permission

## 🎯 **Benefits**

1. **Scalable**: Add new permissions without creating new functions
2. **Consistent**: Same pattern for all permissions
3. **Flexible**: Multiple ways to use based on needs
4. **Readable**: Clear, self-documenting code
5. **Maintainable**: Easy to update and extend

## ⚡ **Quick Reference**

```typescript
// Most common patterns:
Auth.contextual("permission.key"); // Auto-detect context
PermissionGuards.domain.action(); // Predefined groups
Auth.requireAny(["perm1", "perm2"]); // Any permission
PermissionGuards.custom("new.permission"); // Custom permission
```

This system can handle hundreds of permissions without needing individual helper functions! 🎉
