import { db } from "@/db/connection";
import { organizerMembersTable } from "@/db/schema/organizer/organizer_members_events.db";
import {
  organizerRolesTable,
  organizerRolePermissionsTable,
} from "@/db/schema/organizer/organizer_roles.db";
import { eq, and, inArray, isNull, or } from "drizzle-orm";
import logger from "@/lib/logger";
import type { PermissionKey } from "@/constants/permissions";

// Parameter types for RBACService functions
export type GetUserEffectivePermissionsParams = {
  userId: string;
  organizerId: string;
  eventId?: string | null;
};

export type UserHasPermissionParams = GetUserEffectivePermissionsParams & {
  permissionKey: PermissionKey;
};

export type UserHasAnyPermissionParams = GetUserEffectivePermissionsParams & {
  permissionKeys: PermissionKey[];
};

export type GetUserRolesParams = GetUserEffectivePermissionsParams;

export type RemoveUserRoleAssignmentsParams = {
  userId: string;
  organizerId: string;
  roleIds: string[];
  eventId?: string;
};

export type RemoveTeamMemberParams = GetUserEffectivePermissionsParams;

export type IsTeamMemberParams = GetUserEffectivePermissionsParams;

export namespace RBACService {
  /**
   * Get all effective permissions for a user in a given scope
   */
  export async function getUserEffectivePermissions({
    userId,
    organizerId,
    eventId,
  }: GetUserEffectivePermissionsParams): Promise<PermissionKey[]> {
    const whereClauses: any[] = [
      eq(organizerMembersTable.userId, userId),
      eq(organizerMembersTable.organizerId, organizerId),
      eq(organizerRolesTable.state, "active"),
      eq(organizerRolePermissionsTable.state, "active"),
    ];

    if (eventId === null) {
      // When eventId is explicitly null (enforceOrganizerLevel: true), only check organizer-level permissions
      whereClauses.push(isNull(organizerMembersTable.eventId));
    } else if (eventId !== undefined) {
      // When eventId is provided, check both event-specific and organizer-level permissions
      whereClauses.push(
        or(eq(organizerMembersTable.eventId, eventId), isNull(organizerMembersTable.eventId)),
      );
    }
    // When eventId is undefined, don't add any eventId filter - this allows both organizer-level and event-specific permissions

    // Debug: Check if user has any members records
    await db
      .select()
      .from(organizerMembersTable)
      .where(
        and(
          eq(organizerMembersTable.userId, userId),
          eq(organizerMembersTable.organizerId, organizerId),
        ),
      );

    // Debug: Check roles for this organizer
    const roles = await db
      .select()
      .from(organizerRolesTable)
      .where(eq(organizerRolesTable.organizerId, organizerId));

    // Debug: Check permissions for these roles
    if (roles.length > 0) {
      const roleIds = roles.map((r) => r.id);
      await db
        .select()
        .from(organizerRolePermissionsTable)
        .where(inArray(organizerRolePermissionsTable.roleId, roleIds));
    }

    const filteredWhereClauses = whereClauses.filter(Boolean);
    if (filteredWhereClauses.length === 0) {
      throw new Error("RBACService: whereClauses must not be empty");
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
      .where(and(...filteredWhereClauses));

    // Return unique permissions
    return [...new Set(permissions.map((p) => p.permissionKey as PermissionKey))];
  }

  /**
   * Check if a user has a specific permission
   */
  export async function userHasPermission({
    userId,
    organizerId,
    eventId,
    permissionKey,
  }: UserHasPermissionParams): Promise<boolean> {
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
  }: UserHasAnyPermissionParams): Promise<boolean> {
    const permissions = await getUserEffectivePermissions({ userId, organizerId, eventId });
    const hasPermission = permissionKeys.some((key) => permissions.includes(key));

    return hasPermission;
  }

  /**
   * Get all roles assigned to a user
   */
  export async function getUserRoles({ userId, organizerId, eventId }: GetUserRolesParams) {
    const whereClauses: any[] = [
      eq(organizerMembersTable.userId, userId),
      eq(organizerMembersTable.organizerId, organizerId),
      eq(organizerRolesTable.state, "active"),
    ];

    if (eventId === null) {
      // When eventId is explicitly null (enforceOrganizerLevel: true), only check organizer-level permissions
      whereClauses.push(isNull(organizerMembersTable.eventId));
    } else if (eventId !== undefined) {
      // When eventId is provided, check both event-specific and organizer-level permissions
      whereClauses.push(
        or(eq(organizerMembersTable.eventId, eventId), isNull(organizerMembersTable.eventId)),
      );
    }
    // When eventId is undefined, don't add any eventId filter - this allows both organizer-level and event-specific permissions

    const filteredWhereClauses = whereClauses.filter(Boolean);
    if (filteredWhereClauses.length === 0) {
      throw new Error("RBACService: whereClauses must not be empty");
    }
    const rolesQuery = db
      .select({
        role: organizerRolesTable,
        assignment: organizerMembersTable,
      })
      .from(organizerMembersTable)
      .innerJoin(organizerRolesTable, eq(organizerMembersTable.roleId, organizerRolesTable.id))
      .where(and(...filteredWhereClauses));
    return await rolesQuery;
  }

  /**
   * Remove role assignments from a user
   */
  export async function removeUserRoleAssignments({
    userId,
    organizerId,
    roleIds,
    eventId,
  }: RemoveUserRoleAssignmentsParams) {
    const whereClauses: any[] = [
      eq(organizerMembersTable.userId, userId),
      eq(organizerMembersTable.organizerId, organizerId),
      inArray(organizerMembersTable.roleId, roleIds),
    ];

    if (eventId) {
      whereClauses.push(
        or(eq(organizerMembersTable.eventId, eventId), isNull(organizerMembersTable.eventId)),
      );
    } else {
      whereClauses.push(isNull(organizerMembersTable.eventId));
    }

    const filteredWhereClauses = whereClauses.filter(Boolean);
    if (filteredWhereClauses.length === 0) {
      throw new Error("RBACService: whereClauses must not be empty");
    }
    const updatedAssignments = await db
      .update(organizerMembersTable)
      .set({ updatedAt: new Date() })
      .where(and(...filteredWhereClauses))
      .returning();

    logger.audit("Role assignments removed via RBAC service", {
      module: "organizer",
      userId,
      organizerId,
      roleIds,
      eventId,
      removedCount: updatedAssignments.length,
      action: "service:rbac:removeUserRoleAssignments",
    });

    return updatedAssignments;
  }

  /**
   * Remove all role assignments for a user (team member removal)
   */
  export async function removeTeamMember({ userId, organizerId, eventId }: RemoveTeamMemberParams) {
    const whereClauses: any[] = [
      eq(organizerMembersTable.userId, userId),
      eq(organizerMembersTable.organizerId, organizerId),
    ];

    if (eventId === null) {
      // When eventId is explicitly null (enforceOrganizerLevel: true), only check organizer-level permissions
      whereClauses.push(isNull(organizerMembersTable.eventId));
    } else if (eventId !== undefined) {
      // When eventId is provided, check both event-specific and organizer-level permissions
      whereClauses.push(
        or(eq(organizerMembersTable.eventId, eventId), isNull(organizerMembersTable.eventId)),
      );
    }
    // When eventId is undefined, don't add any eventId filter - this allows both organizer-level and event-specific permissions

    const filteredWhereClauses = whereClauses.filter(Boolean);
    if (filteredWhereClauses.length === 0) {
      throw new Error("RBACService: whereClauses must not be empty");
    }
    const removedAssignments = await db
      .update(organizerMembersTable)
      .set({ updatedAt: new Date() })
      .where(and(...filteredWhereClauses))
      .returning();

    logger.audit("Team member removed via RBAC service", {
      module: "organizer",
      userId,
      organizerId,
      eventId,
      removedAssignmentsCount: removedAssignments.length,
      action: "service:rbac:removeTeamMember",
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
  }: IsTeamMemberParams): Promise<boolean> {
    const roles = await getUserRoles({ userId, organizerId, eventId });
    return roles.length > 0;
  }
}
