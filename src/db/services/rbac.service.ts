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
  /**
   * If true, when eventId is not provided, fetch permissions from all events under the organizer
   */
  getFromAllEvents?: boolean;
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
    getFromAllEvents = false,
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
    } else {
      if (getFromAllEvents) {
        // if event id is not provided, check all event assignments for this organizer
        const eventAssignments = await db.query.organizerMembersEventsTable.findMany({
          where: and(
            eq(organizerMembersEventsTable.userId, userId),
            eq(organizerMembersEventsTable.organizerId, organizerId),
          ),
          with: {
            role: {
              with: {
                permissions: true,
              },
            },
          },
        });

        // Add event-specific permissions from all events under this organizer
        eventAssignments
          .filter((assignment) => assignment.role && assignment.role.state === "active")
          .forEach((assignment) => {
            assignment.role.permissions
              .filter((perm) => perm.state === "active")
              .forEach((perm) => permissions.add(perm.permissionKey));
          });
      }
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
    getFromAllEvents = false,
  }: UserHasAnyPermissionParams): Promise<boolean> {
    const permissions = await getUserEffectivePermissions({
      userId,
      organizerId,
      eventId,
      getFromAllEvents,
    });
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

  /**
   * Get all permissions for a user across organizer and event levels
   * This includes all organizer-level permissions and event-specific permissions
   * @param userId - The ID of the user
   * @param organizerId - The ID of the organizer
   * @returns A tuple containing [organizerPermissions, eventPermissions]
   */
  export async function getAllUserPermissions({
    userId,
    organizerId,
  }: {
    userId: string;
    organizerId: string;
  }): Promise<{
    organizerPermissions: PermissionKey[];
    eventPermissions: Record<string, PermissionKey[]>;
  }> {
    // Store organizer level permissions
    const organizerPermissions = new Set<PermissionKey>();

    // Store event level permissions by eventId
    const eventPermissions: Record<string, Set<PermissionKey>> = {};

    // 1. Get organizer-level permissions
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

    // Add organizer-level permissions if user is a team member
    if (memberRecord?.role?.state === "active") {
      memberRecord.role.permissions
        .filter((perm) => perm.state === "active")
        .forEach((perm) => organizerPermissions.add(perm.permissionKey));
    }

    // 2. Get all event-level permissions
    const eventAssignments = await db.query.organizerMembersEventsTable.findMany({
      where: and(
        eq(organizerMembersEventsTable.userId, userId),
        eq(organizerMembersEventsTable.organizerId, organizerId),
      ),
      with: {
        role: {
          with: {
            permissions: true,
          },
        },
      },
    });

    // Process event-specific permissions
    eventAssignments
      .filter(
        (assignment): assignment is typeof assignment & { eventId: string } =>
          assignment.role?.state === "active" && Boolean(assignment.eventId),
      )
      .forEach((assignment) => {
        // Initialize permission set for this event if it doesn't exist
        if (!eventPermissions[assignment.eventId]) {
          eventPermissions[assignment.eventId] = new Set<PermissionKey>();
        }

        // Add active permissions for this event
        assignment.role.permissions
          .filter((perm) => perm.state === "active")
          .forEach((perm) => eventPermissions[assignment.eventId].add(perm.permissionKey));
      });

    // Convert Sets to arrays for the return value
    return {
      organizerPermissions: Array.from(organizerPermissions),
      eventPermissions: Object.fromEntries(
        Object.entries(eventPermissions).map(([eventId, permissions]) => [
          eventId,
          Array.from(permissions),
        ]),
      ),
    };
  }
}
