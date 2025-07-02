import { db } from "@/db/connection";
import { eventMembersTable } from "@/db/schema/event/event_members.db";
import { eventRolesTable } from "@/db/schema/event/event_roles.db";
import { eventRolePermissionsTable } from "@/db/schema/event/event_roles.db";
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
    const whereClauses = [
      eq(eventMembersTable.userId, userId),
      eq(eventMembersTable.organizerId, organizerId),
      eq(eventMembersTable.isActive, true),
      eq(eventRolesTable.state, "active"),
      eq(eventRolePermissionsTable.state, "active"),
    ];

    if (eventId) {
      whereClauses.push(eq(eventMembersTable.eventId, eventId));
    } else {
      whereClauses.push(isNull(eventMembersTable.eventId));
    }

    const permissions = await db
      .select({
        permissionKey: eventRolePermissionsTable.permissionKey,
      })
      .from(eventMembersTable)
      .innerJoin(eventRolesTable, eq(eventMembersTable.roleId, eventRolesTable.id))
      .innerJoin(
        eventRolePermissionsTable,
        eq(eventRolesTable.id, eventRolePermissionsTable.roleId),
      )
      .where(and(...whereClauses));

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
  }): Promise<boolean> {
    const permissions = await getUserEffectivePermissions({ userId, organizerId, eventId });
    return permissionKeys.some((key) => permissions.includes(key));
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
      eq(eventMembersTable.userId, userId),
      eq(eventMembersTable.organizerId, organizerId),
      eq(eventMembersTable.isActive, true),
      eq(eventRolesTable.state, "active"),
    ];

    if (eventId) {
      whereClauses.push(eq(eventMembersTable.eventId, eventId));
    } else {
      whereClauses.push(isNull(eventMembersTable.eventId));
    }

    return await db
      .select({
        role: eventRolesTable,
        assignment: eventMembersTable,
      })
      .from(eventMembersTable)
      .innerJoin(eventRolesTable, eq(eventMembersTable.roleId, eventRolesTable.id))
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
      eq(eventMembersTable.userId, userId),
      eq(eventMembersTable.organizerId, organizerId),
      inArray(eventMembersTable.roleId, roleIds),
      eq(eventMembersTable.isActive, true),
    ];

    if (eventId) {
      whereClauses.push(eq(eventMembersTable.eventId, eventId));
    } else {
      whereClauses.push(isNull(eventMembersTable.eventId));
    }

    const updatedAssignments = await db
      .update(eventMembersTable)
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
      eq(eventMembersTable.userId, userId),
      eq(eventMembersTable.organizerId, organizerId),
      eq(eventMembersTable.isActive, true),
    ];

    if (eventId) {
      whereClauses.push(eq(eventMembersTable.eventId, eventId));
    } else {
      whereClauses.push(isNull(eventMembersTable.eventId));
    }

    const removedAssignments = await db
      .update(eventMembersTable)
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
