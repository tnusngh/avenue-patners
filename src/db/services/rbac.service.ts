import { db } from "@/db/connection";
import { organizerMembersTable } from "@/db/schema/organizer/organizer_members.db";
import { organizerMembersEventsTable } from "@/db/schema/organizer/organizer_members_events.db";
import { eq, and, inArray, isNull } from "drizzle-orm";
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
    const permissions = new Set<PermissionKey>();

    // Check if user is a team member of the organizer (parent table)
    const memberRecord = await db.query.organizerMembersTable.findFirst({
      where: and(
        eq(organizerMembersTable.userId, userId),
        eq(organizerMembersTable.organizerId, organizerId),
        eq(organizerMembersTable.isActive, true),
        eq(organizerMembersTable.isTeamMember, true),
        isNull(organizerMembersTable.deletedAt),
      ),
      with: {
        role: {
          with: {
            permissions: true,
          },
        },
      },
    });

    // Add organizer-level permissions (from parent table) if user is a team member
    if (memberRecord && memberRecord.role && memberRecord.role.state === "active") {
      memberRecord.role.permissions
        .filter((perm: any) => perm.state === "active")
        .forEach((perm: any) => permissions.add(perm.permissionKey));
    }

    // If eventId is provided, also check event-specific permissions
    if (eventId !== undefined && eventId !== null) {
      const eventAssignments = await db.query.organizerMembersEventsTable.findMany({
        where: and(
          eq(organizerMembersEventsTable.userId, userId),
          eq(organizerMembersEventsTable.organizerId, organizerId),
          eq(organizerMembersEventsTable.eventId, eventId),
        ),
        with: {
          role: {
            with: {
              permissions: true,
            },
          },
        },
      });

      // Add event-specific permissions
      eventAssignments
        .filter((assignment) => assignment.role && assignment.role.state === "active")
        .forEach((assignment) => {
          assignment.role.permissions
            .filter((perm: any) => perm.state === "active")
            .forEach((perm: any) => permissions.add(perm.permissionKey));
        });
    }

    return Array.from(permissions);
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
    const roles: Array<{ role: any; assignment: any }> = [];

    // Get organizer-level role (from parent table)
    const memberRecord = await db.query.organizerMembersTable.findFirst({
      where: and(
        eq(organizerMembersTable.userId, userId),
        eq(organizerMembersTable.organizerId, organizerId),
        eq(organizerMembersTable.isActive, true),
        eq(organizerMembersTable.isTeamMember, true),
      ),
      with: {
        role: true,
      },
    });

    if (memberRecord && memberRecord.role && memberRecord.role.state === "active") {
      roles.push({
        role: memberRecord.role,
        assignment: memberRecord,
      });
    }

    // If eventId is provided, also get event-specific roles
    if (eventId !== undefined && eventId !== null) {
      const eventAssignments = await db.query.organizerMembersEventsTable.findMany({
        where: and(
          eq(organizerMembersEventsTable.userId, userId),
          eq(organizerMembersEventsTable.organizerId, organizerId),
          eq(organizerMembersEventsTable.eventId, eventId),
        ),
        with: {
          role: true,
        },
      });

      eventAssignments
        .filter((assignment) => assignment.role && assignment.role.state === "active")
        .forEach((assignment) => {
          roles.push({
            role: assignment.role,
            assignment: assignment,
          });
        });
    }

    return roles;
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
    let removedAssignments: any[] = [];

    if (eventId) {
      // Remove from event-specific assignments (child table)
      const eventRemoved = await db
        .delete(organizerMembersEventsTable)
        .where(
          and(
            eq(organizerMembersEventsTable.userId, userId),
            eq(organizerMembersEventsTable.organizerId, organizerId),
            eq(organizerMembersEventsTable.eventId, eventId),
            inArray(organizerMembersEventsTable.roleId, roleIds),
          ),
        )
        .returning();

      removedAssignments = [...removedAssignments, ...eventRemoved];
    } else {
      // Remove from organizer-level assignments (parent table) - deactivate member
      const organizerRemoved = await db
        .update(organizerMembersTable)
        .set({
          isActive: false, // Deactivate the member instead of removing roleId
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(organizerMembersTable.userId, userId),
            eq(organizerMembersTable.organizerId, organizerId),
            inArray(organizerMembersTable.roleId, roleIds),
          ),
        )
        .returning();

      removedAssignments = [...removedAssignments, ...organizerRemoved];
    }

    logger.audit("Role assignments removed via RBAC service", {
      module: "organizer",
      userId,
      organizerId,
      roleIds,
      eventId,
      removedCount: removedAssignments.length,
      action: "service:rbac:removeUserRoleAssignments",
    });

    return removedAssignments;
  }

  /**
   * Remove all role assignments for a user (team member removal)
   */
  export async function removeTeamMember({ userId, organizerId, eventId }: RemoveTeamMemberParams) {
    let removedAssignments: any[] = [];

    if (eventId === null) {
      // Remove organizer-level membership (parent table) - deactivate the member
      const organizerRemoved = await db
        .update(organizerMembersTable)
        .set({
          isActive: false,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(organizerMembersTable.userId, userId),
            eq(organizerMembersTable.organizerId, organizerId),
          ),
        )
        .returning();

      removedAssignments = [...removedAssignments, ...organizerRemoved];
    } else if (eventId !== undefined) {
      // Remove event-specific assignments (child table)
      const eventRemoved = await db
        .delete(organizerMembersEventsTable)
        .where(
          and(
            eq(organizerMembersEventsTable.userId, userId),
            eq(organizerMembersEventsTable.organizerId, organizerId),
            eq(organizerMembersEventsTable.eventId, eventId),
          ),
        )
        .returning();

      removedAssignments = [...removedAssignments, ...eventRemoved];
    } else {
      // Remove all assignments (both organizer-level and event-specific)
      const eventRemoved = await db
        .delete(organizerMembersEventsTable)
        .where(
          and(
            eq(organizerMembersEventsTable.userId, userId),
            eq(organizerMembersEventsTable.organizerId, organizerId),
          ),
        )
        .returning();

      const organizerRemoved = await db
        .update(organizerMembersTable)
        .set({
          isActive: false,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(organizerMembersTable.userId, userId),
            eq(organizerMembersTable.organizerId, organizerId),
          ),
        )
        .returning();

      removedAssignments = [...removedAssignments, ...eventRemoved, ...organizerRemoved];
    }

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
