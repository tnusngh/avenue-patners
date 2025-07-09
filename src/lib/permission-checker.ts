import { RBACService } from "@/db/services/rbac.service";
import type { User } from "@/db/schema";
import { UserRole } from "@/db/schema/user/users.db";

/**
 * Utility class for checking permissions in your application
 * Provides helper methods for common permission checking scenarios
 */
export class PermissionChecker {
  private user: User;
  
  constructor(user: User) {
    this.user = user;
  }

  /**
   * Check if user is super admin (bypasses all permission checks)
   */
  isSuperAdmin(): boolean {
    return this.user.role === UserRole.SUPER_ADMIN;
  }

  /**
   * Check if user has a specific permission
   */
  async hasPermission(
    permissionKey: string, 
    organizerId: string, 
    eventId?: string
  ): Promise<boolean> {
    if (this.isSuperAdmin()) return true;

    return await RBACService.userHasPermission({
      userId: this.user.id,
      organizerId,
      eventId,
      permissionKey,
    });
  }

  /**
   * Check if user has any of the specified permissions
   */
  async hasAnyPermission(
    permissionKeys: string[], 
    organizerId: string, 
    eventId?: string
  ): Promise<boolean> {
    if (this.isSuperAdmin()) return true;

    return await RBACService.userHasAnyPermission({
      userId: this.user.id,
      organizerId,
      eventId,
      permissionKeys,
    });
  }

  /**
   * Check if user has all of the specified permissions
   */
  async hasAllPermissions(
    permissionKeys: string[], 
    organizerId: string, 
    eventId?: string
  ): Promise<boolean> {
    if (this.isSuperAdmin()) return true;

    for (const permissionKey of permissionKeys) {
      const hasPermission = await RBACService.userHasPermission({
        userId: this.user.id,
        organizerId,
        eventId,
        permissionKey,
      });
      
      if (!hasPermission) return false;
    }
    
    return true;
  }

  /**
   * Get all effective permissions for user
   */
  async getEffectivePermissions(
    organizerId: string, 
    eventId?: string
  ): Promise<string[]> {
    if (this.isSuperAdmin()) {
      // Super admin has all permissions
      return [
        "event:view", "event:edit", "event:delete", "event:create",
        "ticket:checkin", "ticket:manage",
        "finance:view", "finance:manage",
        "analytics:view", "analytics:export",
        "team:manage", "roles:manage"
      ];
    }

    return await RBACService.getUserEffectivePermissions({
      userId: this.user.id,
      organizerId,
      eventId,
    });
  }

  /**
   * Check if user is a team member (has any role)
   */
  async isTeamMember(organizerId: string, eventId?: string): Promise<boolean> {
    if (this.isSuperAdmin()) return true;

    return await RBACService.isTeamMember({
      userId: this.user.id,
      organizerId,
      eventId,
    });
  }

  /**
   * Get permission summary for UI rendering
   */
  async getPermissionSummary(organizerId: string, eventId?: string) {
    const permissions = await this.getEffectivePermissions(organizerId, eventId);
    
    return {
      // Event permissions
      canViewEvents: permissions.includes("event:view"),
      canEditEvents: permissions.includes("event:edit"),
      canCreateEvents: permissions.includes("event:create") || permissions.includes("event:edit"),
      canDeleteEvents: permissions.includes("event:delete") || permissions.includes("event:edit"),
      
      // Ticket permissions
      canCheckinTickets: permissions.includes("ticket:checkin"),
      canManageTickets: permissions.includes("ticket:manage"),
      
      // Finance permissions
      canViewFinances: permissions.includes("finance:view"),
      canManageFinances: permissions.includes("finance:manage"),
      
      // Analytics permissions
      canViewAnalytics: permissions.includes("analytics:view"),
      canExportAnalytics: permissions.includes("analytics:export"),
      
      // Team permissions
      canManageTeam: permissions.includes("team:manage"),
      canManageRoles: permissions.includes("roles:manage"),
      
      // Raw permissions for custom checks
      allPermissions: permissions,
      isAdmin: this.isSuperAdmin(),
    };
  }

  /**
   * Create scoped checker for specific organizer/event
   */
  forScope(organizerId: string, eventId?: string) {
    return {
      hasPermission: (permissionKey: string) => 
        this.hasPermission(permissionKey, organizerId, eventId),
      
      hasAnyPermission: (permissionKeys: string[]) => 
        this.hasAnyPermission(permissionKeys, organizerId, eventId),
      
      hasAllPermissions: (permissionKeys: string[]) => 
        this.hasAllPermissions(permissionKeys, organizerId, eventId),
      
      getEffectivePermissions: () => 
        this.getEffectivePermissions(organizerId, eventId),
      
      isTeamMember: () => 
        this.isTeamMember(organizerId, eventId),
      
      getPermissionSummary: () => 
        this.getPermissionSummary(organizerId, eventId),
    };
  }
}

/**
 * Permission constants for consistency across the application
 */
export const PERMISSIONS = {
  // Event permissions
  EVENT_VIEW: "event:view",
  EVENT_EDIT: "event:edit", 
  EVENT_CREATE: "event:create",
  EVENT_DELETE: "event:delete",
  
  // Ticket permissions
  TICKET_CHECKIN: "ticket:checkin",
  TICKET_MANAGE: "ticket:manage",
  
  // Finance permissions
  FINANCE_VIEW: "finance:view",
  FINANCE_MANAGE: "finance:manage",
  
  // Analytics permissions
  ANALYTICS_VIEW: "analytics:view",
  ANALYTICS_EXPORT: "analytics:export",
  
  // Team management permissions
  TEAM_MANAGE: "team:manage",
  ROLES_MANAGE: "roles:manage",
} as const;

/**
 * Permission groups for bulk checking
 */
export const PERMISSION_GROUPS = {
  EVENT_MANAGEMENT: [PERMISSIONS.EVENT_VIEW, PERMISSIONS.EVENT_EDIT],
  FINANCIAL_ACCESS: [PERMISSIONS.FINANCE_VIEW, PERMISSIONS.ANALYTICS_VIEW],
  FULL_EVENT_ACCESS: [PERMISSIONS.EVENT_VIEW, PERMISSIONS.EVENT_EDIT, PERMISSIONS.TICKET_CHECKIN],
  ADMIN_ACCESS: [PERMISSIONS.TEAM_MANAGE, PERMISSIONS.ROLES_MANAGE],
} as const;

/**
 * Helper function to create permission checker from context
 */
export function createPermissionChecker(user: User): PermissionChecker {
  return new PermissionChecker(user);
}

/**
 * Quick permission check function for use in handlers
 */
export async function checkPermission(
  user: User,
  permissionKey: string,
  organizerId: string,
  eventId?: string
): Promise<boolean> {
  const checker = new PermissionChecker(user);
  return await checker.hasPermission(permissionKey, organizerId, eventId);
}
