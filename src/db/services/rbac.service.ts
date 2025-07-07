import { db } from "@/db/connection";
import { organizerMembersTable } from "@/db/schema/organizer/organizer_members.db";
import { organizerRolesTable, organizerRolePermissionsTable } from "@/db/schema/organizer/organizer_roles.db";
import { eq, and, inArray, isNull } from "drizzle-orm";
import logger from "@/lib/logger";

export namespace RBACService {
  /**
   * Get all effective permissions for a user in a given scope
   */
  export async function getUserEffectivePermissions({
    userId,
    organizerId,
    eventId,
  }: {
    userId: string;
    organizerId: string;
    eventId?: string;
  }) {
    logger.info("Getting user effective permissions", {
      module: "auth",
      action: "getUserEffectivePermissions",
      userId,
      organizerId,
      eventId,
    });

    const whereClauses = [
      eq(organizerMembersTable.userId, userId),
      eq(organizerMembersTable.organizerId, organizerId),
      eq(organizerMembersTable.isActive, true),
      eq(organizerRolesTable.state, "active"),
      eq(organizerRolePermissionsTable.state, "active"),
    ];

    if (eventId) {
      whereClauses.push(eq(organizerMembersTable.eventId, eventId));
    } else {
      whereClauses.push(isNull(organizerMembersTable.eventId));
    }

    // Debug: Check if user has any members records
    const memberRecords = await db
      .select()
      .from(organizerMembersTable)
      .where(
        and(
          eq(organizerMembersTable.userId, userId),
          eq(organizerMembersTable.organizerId, organizerId),
        )
      );
    
    logger.info("Found member records", {
      module: "auth",
      action: "getUserEffectivePermissions",
      userId,
      organizerId,
      memberRecords,
    });

    // Debug: Check roles for this organizer
    const roles = await db
      .select()
      .from(organizerRolesTable)
      .where(eq(organizerRolesTable.organizerId, organizerId));
    
    logger.info("Found roles for organizer", {
      module: "auth",
      action: "getUserEffectivePermissions",
      organizerId,
      roles,
    });

    // Debug: Check permissions for these roles
    if (roles.length > 0) {
      const roleIds = roles.map(r => r.id);
      const rolePermissions = await db
        .select()
        .from(organizerRolePermissionsTable)
        .where(inArray(organizerRolePermissionsTable.roleId, roleIds));
      
      logger.info("Found permissions for roles", {
        module: "auth",
        action: "getUserEffectivePermissions",
        organizerId,
        rolePermissions,
      });
    }

    const permissions = await db
      .select({
        permissionKey: organizerRolePermissionsTable.permissionKey,
      })
      .from(organizerMembersTable)
      .innerJoin(organizerRolesTable, eq(organizerMembersTable.roleId, organizerRolesTable.id))
      .innerJoin(
        organizerRolePermissionsTable,
        eq(organizerRolesTable.id, organizerRolePermissionsTable.roleId),
      )
      .where(and(...whereClauses));

    logger.info("Permission query result", {
      module: "auth",
      action: "getUserEffectivePermissions",
      userId,
      organizerId,
      eventId,
      permissions,
      whereClausesCount: whereClauses.length,
    });

    // Return unique permissions
    return [...new Set(permissions.map((p) => p.permissionKey))];
  }

  /**
   * Check if a user has a specific permission
   */
  export async function userHasPermission({
    userId,
    organizerId,
    eventId,
    permissionKey,
  }: {
    userId: string;
    organizerId: string;
    eventId?: string;
    permissionKey: string;
  }): Promise<boolean> {
    const permissions = await getUserEffectivePermissions({ userId, organizerId, eventId });
    return permissions.includes(permissionKey);
  }

  /**
   * Check if a user has any of the specified permissions
   */
  export async function userHasAnyPermission({
    userId,
    organizerId,
    eventId,
    permissionKeys,
  }: {
    userId: string;
    organizerId: string;
    eventId?: string;
    permissionKeys: string[];
  }): Promise<boolean> {    // Debug logging
    logger.info("Checking permissions", {
      module: "auth",
      action: "userHasAnyPermission",
      userId,
      organizerId,
      eventId,
      permissionKeys,
    });

    const permissions = await getUserEffectivePermissions({ userId, organizerId, eventId });
    
    logger.info("Retrieved permissions", {
      module: "auth",
      action: "userHasAnyPermission",
      userId,
      organizerId,
      eventId,
      permissions,
    });

    const hasPermission = permissionKeys.some((key) => permissions.includes(key));
    
    logger.info("Permission check result", {
      module: "auth",
      action: "userHasAnyPermission",
      hasPermission,
      requiredPermissions: permissionKeys,
      userPermissions: permissions,
    });

    return hasPermission;
  }

  /**
   * Get all roles assigned to a user
   */
  export async function getUserRoles({
    userId,
    organizerId,
    eventId,
  }: {
    userId: string;
    organizerId: string;
    eventId?: string;
  }) {
    const whereClauses = [
      eq(organizerMembersTable.userId, userId),
      eq(organizerMembersTable.organizerId, organizerId),
      eq(organizerMembersTable.isActive, true),
      eq(organizerRolesTable.state, "active"),
    ];

    if (eventId) {
      whereClauses.push(eq(organizerMembersTable.eventId, eventId));
    } else {
      whereClauses.push(isNull(organizerMembersTable.eventId));
    }

    return await db
      .select({
        role: organizerRolesTable,
        assignment: organizerMembersTable,
      })
      .from(organizerMembersTable)
      .innerJoin(organizerRolesTable, eq(organizerMembersTable.roleId, organizerRolesTable.id))
      .where(and(...whereClauses));
  }

  /**
   * Remove role assignments from a user
   */
  export async function removeUserRoleAssignments({
    userId,
    organizerId,
    roleIds,
    eventId,
  }: {
    userId: string;
    organizerId: string;
    roleIds: string[];
    eventId?: string;
  }) {
    const whereClauses = [
      eq(organizerMembersTable.userId, userId),
      eq(organizerMembersTable.organizerId, organizerId),
      inArray(organizerMembersTable.roleId, roleIds),
      eq(organizerMembersTable.isActive, true),
    ];

    if (eventId) {
      whereClauses.push(eq(organizerMembersTable.eventId, eventId));
    } else {
      whereClauses.push(isNull(organizerMembersTable.eventId));
    }

    const updatedAssignments = await db
      .update(organizerMembersTable)
      .set({ isActive: false, updatedAt: new Date() })
      .where(and(...whereClauses))
      .returning();

    logger.info("Role assignments removed via RBAC service", {
      module: "organizer",
      userId,
      organizerId,
      roleIds,
      eventId,
      removedCount: updatedAssignments.length,
    });

    return updatedAssignments;
  }

  /**
   * Remove all role assignments for a user (team member removal)
   */
  export async function removeTeamMember({
    userId,
    organizerId,
    eventId,
  }: {
    userId: string;
    organizerId: string;
    eventId?: string;
  }) {
    const whereClauses = [
      eq(organizerMembersTable.userId, userId),
      eq(organizerMembersTable.organizerId, organizerId),
      eq(organizerMembersTable.isActive, true),
    ];

    if (eventId) {
      whereClauses.push(eq(organizerMembersTable.eventId, eventId));
    } else {
      whereClauses.push(isNull(organizerMembersTable.eventId));
    }

    const removedAssignments = await db
      .update(organizerMembersTable)
      .set({ isActive: false, updatedAt: new Date() })
      .where(and(...whereClauses))
      .returning();

    logger.info("Team member removed via RBAC service", {
      module: "organizer",
      userId,
      organizerId,
      eventId,
      removedAssignmentsCount: removedAssignments.length,
    });

    return removedAssignments;
  }

  /**
   * Check if a user is a team member (has any active role)
   */
  export async function isTeamMember({
    userId,
    organizerId,
    eventId,
  }: {
    userId: string;
    organizerId: string;
    eventId?: string;
  }): Promise<boolean> {
    const roles = await getUserRoles({ userId, organizerId, eventId });
    return roles.length > 0;
  }
}
