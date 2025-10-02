import { db } from "@/db/connection";
import {
  organizerMembersTable,
  type OrganizerMember,
} from "@/db/schema/organizer/organizer_members.db";
import {
  organizerMembersEventsTable,
  type OrganizerMemberEvents,
} from "@/db/schema/organizer/organizer_members_events.db";
import { type OrganizerRole } from "@/db/schema/organizer/organizer_roles.db";
import { eq, and, isNull } from "drizzle-orm";
import type { PermissionKey } from "@/constants/permissions";

// Parameter types for RBACService functions
export type GetUserEffectivePermissionsParams = {
  userId: string;
  organizerId: string;
  eventId?: string | null;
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

export type UserRoleAssignment = {
  role: OrganizerRole & {
    permissions: Array<{
      id: string;
      roleId: string;
      permissionKey: PermissionKey;
      state: string;
      createdAt: Date;
    }>;
  };
  assignment: OrganizerMember | OrganizerMemberEvents;
};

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
        .filter((perm) => perm.state === "active")
        .forEach((perm) => permissions.add(perm.permissionKey));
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
            .filter((perm) => perm.state === "active")
            .forEach((perm) => permissions.add(perm.permissionKey));
        });
    }

    return Array.from(permissions);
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
  export async function getUserRoles({
    userId,
    organizerId,
    eventId,
  }: GetUserRolesParams): Promise<UserRoleAssignment[]> {
    const roles: UserRoleAssignment[] = [];

    // Get organizer-level role (from parent table)
    const memberRecord = await db.query.organizerMembersTable.findFirst({
      where: and(
        eq(organizerMembersTable.userId, userId),
        eq(organizerMembersTable.organizerId, organizerId),
        eq(organizerMembersTable.isActive, true),
        eq(organizerMembersTable.isTeamMember, true),
      ),
      with: {
        role: {
          with: {
            permissions: true,
          },
        },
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
          role: {
            with: {
              permissions: true,
            },
          },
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
}
