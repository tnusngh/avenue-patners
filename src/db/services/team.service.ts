import { db } from "@/db/connection";
import { organizerMembersTable, organizerRolesTable, userTable } from "@/db/schema";
import { eq, and, isNull, inArray, or, sql } from "drizzle-orm";
import logger from "@/lib/logger";
import { PermissionKey } from "@/constants/permissions";
import { OrganizerService } from "./organizer.service";

export namespace TeamService {
  /**
   * Get team members for an organizer with optional event filtering
   * @param organizerId - The organizer ID
   * @param eventId - Optional event ID to filter by
   * @returns Array of team members with their roles and assignments
   */
  export async function getTeamMembers({
    organizerId,
    eventId,
    searchQuery,
    sortBy,
    sortOrder,
  }: {
    organizerId: string;
    eventId?: string;
    searchQuery?: string;
    sortBy?: "name" | "role" | "eventAssigned";
    sortOrder?: "asc" | "desc";
  }) {
    try {
      // Build where clause
      const whereClauses = [eq(organizerMembersTable.organizerId, organizerId)];
      const organizer = await OrganizerService.getById(organizerId);

      // If eventId is provided, filter to that specific event
      // If eventId is not provided, show all members (both organizer-level and event-specific)
      if (eventId) {
        whereClauses.push(eq(organizerMembersTable.eventId, eventId));
      }

      // Add search conditions if searchQuery is provided
      if (searchQuery?.trim()) {
        const searchQueryTrimmed = decodeURIComponent(searchQuery.trim());
        whereClauses.push(
          or(
            // Search in user first name using EXISTS subquery
            sql`EXISTS (
              SELECT 1 FROM ${userTable} 
              WHERE ${userTable.id} = ${organizerMembersTable.userId} 
              AND ${userTable.firstName} ILIKE ${`%${searchQueryTrimmed}%`}
            )`,
            // Search in user last name using EXISTS subquery
            sql`EXISTS (
              SELECT 1 FROM ${userTable} 
              WHERE ${userTable.id} = ${organizerMembersTable.userId} 
              AND ${userTable.lastName} ILIKE ${`%${searchQueryTrimmed}%`}
            )`,
            // Search in user email using EXISTS subquery
            sql`EXISTS (
              SELECT 1 FROM ${userTable} 
              WHERE ${userTable.id} = ${organizerMembersTable.userId} 
              AND ${userTable.email} ILIKE ${`%${searchQueryTrimmed}%`}
            )`,
            // Search in role name using EXISTS subquery
            sql`EXISTS (
              SELECT 1 FROM ${organizerRolesTable} 
              WHERE ${organizerRolesTable.id} = ${organizerMembersTable.roleId} 
              AND ${organizerRolesTable.name} ILIKE ${`%${searchQueryTrimmed}%`}
            )`,
            // Search in combined full name using EXISTS subquery
            sql`EXISTS (
              SELECT 1 FROM ${userTable} 
              WHERE ${userTable.id} = ${organizerMembersTable.userId} 
              AND (${userTable.firstName} || ' ' || COALESCE(${userTable.lastName}, '')) ILIKE ${`%${searchQueryTrimmed}%`}
            )`,
          )!,
        );
      }

      // Use Drizzle's query engine with relations
      const rows = await db.query.organizerMembersTable.findMany({
        where: and(...whereClauses),
        with: {
          user: true,
          role: true,
          event: true,
        },
      });

      // Group by user and event, aggregate roles for each event
      const membersMap = new Map();
      for (const row of rows) {
        const userId = row.user.id;

        if (!membersMap.has(userId)) {
          membersMap.set(userId, {
            user: {
              id: row.user.id,
              firstName: row.user.firstName,
              lastName: row.user.lastName,
              email: row.user.email,
              phoneNumber: row.user.phoneNumber,
              isOwner: organizer?.userId === row.user.id ? true : undefined,
            },
            roles: [],
            events: [],
          });
        }

        // Add role if it's active and not already added to user's roles
        if (row.role && row.role.state === "active") {
          const existingRoles = membersMap.get(userId).roles;
          const roleExists = existingRoles.some(
            (existingRole: any) => existingRole.id === row.role.id,
          );
          if (!roleExists) {
            membersMap.get(userId).roles.push({
              id: row.role.id,
              name: row.role.name,
              description: row.role.description,
            });
          }
        }

        // Find or create assignment for this event
        let assignment = membersMap
          .get(userId)
          .events.find((a: any) => a.eventData?.id === row.eventId);

        if (!assignment) {
          assignment = {
            eventData: row.event
              ? {
                  id: row.event.id,
                  name: row.event.name,
                }
              : null,
            roles: [],
            createdAt: row.createdAt,
            updatedAt: row.updatedAt,
          };
          membersMap.get(userId).events.push(assignment);
        }

        // Add role to this event's roles if it's active
        if (row.role && row.role.state === "active") {
          const roleExists = assignment.roles.some((role: any) => role.id === row.role.id);
          if (!roleExists) {
            assignment.roles.push({
              id: row.role.id,
              name: row.role.name,
              description: row.role.description,
            });
          }
        }
      }

      // For each user, get all their assignments (not just the filtered ones)
      let result = Array.from(membersMap.values());

      // If we're not filtering by event, get all assignments for each user
      if (!eventId) {
        for (const member of result) {
          const allAssignments = await db.query.organizerMembersTable.findMany({
            where: and(
              eq(organizerMembersTable.userId, member.user.id),
              eq(organizerMembersTable.organizerId, organizerId),
            ),
            with: {
              role: true,
              event: true,
            },
          });

          // Group assignments by event
          const eventAssignmentsMap = new Map();
          for (const row of allAssignments) {
            const eventKey = row.eventId || "organizer-level";

            if (!eventAssignmentsMap.has(eventKey)) {
              eventAssignmentsMap.set(eventKey, {
                eventData: row.event
                  ? {
                      id: row.event.id,
                      name: row.event.name,
                    }
                  : null,
                roles: [],
                createdAt: row.createdAt,
                updatedAt: row.updatedAt,
              });
            }

            // Add role to this event's roles if it's active
            if (row.role && row.role.state === "active") {
              const roleExists = eventAssignmentsMap
                .get(eventKey)
                .roles.some((role: any) => role.id === row.role.id);
              if (!roleExists) {
                eventAssignmentsMap.get(eventKey).roles.push({
                  id: row.role.id,
                  name: row.role.name,
                  description: row.role.description,
                });
              }
            }
          }

          // Update events with all assignments for this user
          member.events = Array.from(eventAssignmentsMap.values());
        }
      }

      // Apply sorting if specified
      if (sortBy && sortOrder) {
        result = result.sort((a, b) => {
          let aValue: string;
          let bValue: string;

          switch (sortBy) {
            case "name":
              aValue = `${a.user.firstName} ${a.user.lastName || ""}`.trim().toLowerCase();
              bValue = `${b.user.firstName} ${b.user.lastName || ""}`.trim().toLowerCase();
              break;
            case "role":
              // Sort by the first role name, or empty string if no roles
              aValue = a.roles.length > 0 ? a.roles[0].name.toLowerCase() : "";
              bValue = b.roles.length > 0 ? b.roles[0].name.toLowerCase() : "";
              break;
            case "eventAssigned":
              // Sort by the number of events assigned
              aValue = a.events.length.toString();
              bValue = b.events.length.toString();
              break;
            default:
              return 0;
          }

          if (sortOrder === "asc") {
            return aValue.localeCompare(bValue);
          } else {
            return bValue.localeCompare(aValue);
          }
        });
      }

      return result;
    } catch (error) {
      logger.error("Error getting team members:", {
        module: "team",
        action: "service:getTeamMembers",
        organizerId,
        eventId,
        error: error,
      });
      throw error;
    }
  }

  /**
   * Add a team member to an organizer with specific roles by phone number
   * @param phoneNumber - The phone number of the user
   * @param firstName - The first name of the user (optional, only used for new users)
   * @param lastName - The last name of the user (optional, only used for new users)
   * @param organizerId - The organizer ID
   * @param eventId - Optional event ID
   * @returns The created assignments
   */
  export async function addTeamMemberByPhone({
    phoneNumber,
    firstName,
    lastName,
    organizerId,
    eventId,
    email,
  }: {
    phoneNumber: string;
    firstName?: string;
    lastName?: string;
    organizerId: string;
    eventId?: string;
    email?: string;
  }) {
    try {
      // Check if user exists by phone number
      let user = await db.query.userTable.findFirst({
        where: eq(userTable.phoneNumber, phoneNumber),
        columns: { id: true, firstName: true, lastName: true, email: true },
      });

      // If user doesn't exist, create a new user (firstName is required for new users)
      if (!user) {
        if (!firstName) {
          throw new Error("User not found. firstName is required to create a new user.");
        }

        const [newUser] = await db
          .insert(userTable)
          .values({
            phoneNumber,
            firstName,
            lastName: lastName || null,
            email: email || null,
          })
          .returning();
        user = {
          id: newUser.id,
          firstName: newUser.firstName,
          lastName: newUser.lastName,
          email: newUser.email,
        };
      }
      // Note: We don't update existing users as per requirement

      // Check for existing assignments to avoid duplicates using query engine
      const whereConditions = [
        eq(organizerMembersTable.userId, user.id),
        eq(organizerMembersTable.organizerId, organizerId),
      ];

      if (eventId) {
        whereConditions.push(eq(organizerMembersTable.eventId, eventId));
      } else {
        whereConditions.push(isNull(organizerMembersTable.eventId));
      }

      const existingAssignments = await db.query.organizerMembersTable.findMany({
        where: and(...whereConditions),
      });

      const existingRoleIds = existingAssignments.map((assignment) => assignment.roleId);

      // Get all available roles for this organizer
      const availableRoles = await db.query.organizerRolesTable.findMany({
        where: eq(organizerRolesTable.organizerId, organizerId),
      });

      const availableRoleIds = availableRoles.map((role) => role.id);
      const newRoleIds = availableRoleIds.filter((roleId) => !existingRoleIds.includes(roleId));

      if (newRoleIds.length === 0) {
        return {
          assignments: [],
          skippedRoles: existingRoleIds.length,
          message: "User is already assigned to all available roles",
        };
      }

      // Create new team member assignments
      const newAssignments = newRoleIds.map((roleId) => ({
        userId: user.id,
        organizerId,
        roleId,
        eventId: eventId || null,
      }));

      const insertedAssignments = await db
        .insert(organizerMembersTable)
        .values(newAssignments)
        .returning();

      logger.audit("Team member added successfully", {
        module: "team",
        action: "service:addTeamMemberByPhone",
        userId: user.id,
        organizerId,
        roleIds: newRoleIds,
        eventId,
        assignedCount: insertedAssignments.length,
      });

      return {
        assignments: insertedAssignments,
        skippedRoles: existingRoleIds.length,
        assignedRoles: newRoleIds.length,
        user: {
          id: user.id,
          firstName: user.firstName,
          lastName: user.lastName,
          email: user.email,
        },
      };
    } catch (error) {
      logger.error("Error adding team member by phone:", {
        module: "team",
        action: "service:addTeamMemberByPhone",
        phoneNumber,
        organizerId,
        eventId,
        error: error,
      });
      throw error;
    }
  }

  /**
   * Add a team member to an organizer with specific roles
   * @param userId - The user ID to add
   * @param organizerId - The organizer ID
   * @param roleIds - Array of role IDs to assign
   * @param eventId - Optional event ID
   * @returns The created assignments
   */
  export async function addTeamMember({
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
    try {
      // Check if user exists using query engine
      const user = await db.query.userTable.findFirst({
        where: eq(userTable.id, userId),
        columns: { id: true, firstName: true, lastName: true, email: true },
      });

      if (!user) {
        throw new Error("User not found");
      }

      // Check if roles exist and belong to the organizer using query engine
      const roles = await db.query.organizerRolesTable.findMany({
        where: and(
          inArray(organizerRolesTable.id, roleIds),
          eq(organizerRolesTable.organizerId, organizerId),
        ),
      });

      if (roles.length !== roleIds.length) {
        throw new Error("One or more roles not found or do not belong to this organizer");
      }

      // Check for existing assignments to avoid duplicates using query engine
      const whereConditions = [
        eq(organizerMembersTable.userId, userId),
        eq(organizerMembersTable.organizerId, organizerId),
        inArray(organizerMembersTable.roleId, roleIds),
      ];

      if (eventId) {
        whereConditions.push(eq(organizerMembersTable.eventId, eventId));
      } else {
        whereConditions.push(isNull(organizerMembersTable.eventId));
      }

      const existingAssignments = await db.query.organizerMembersTable.findMany({
        where: and(...whereConditions),
      });

      const existingRoleIds = existingAssignments.map((assignment) => assignment.roleId);
      const newRoleIds = roleIds.filter((roleId) => !existingRoleIds.includes(roleId));

      // If no new roles to assign, return early
      if (newRoleIds.length === 0) {
        return {
          assignments: [],
          skippedRoles: existingRoleIds.length,
          assignedRoles: 0,
        };
      }

      // Create new team member assignments
      const newAssignments = newRoleIds.map((roleId) => ({
        userId,
        organizerId,
        roleId,
        eventId: eventId || null,
      }));

      const insertedAssignments = await db
        .insert(organizerMembersTable)
        .values(newAssignments)
        .returning();

      logger.audit("Team member added successfully", {
        module: "team",
        action: "service:addTeamMember",
        userId,
        organizerId,
        roleIds: newRoleIds,
        eventId,
        assignedCount: insertedAssignments.length,
      });

      return {
        assignments: insertedAssignments,
        skippedRoles: existingRoleIds.length,
        assignedRoles: newRoleIds.length,
      };
    } catch (error) {
      logger.error("Error adding team member:", {
        module: "team",
        action: "service:addTeamMember",
        userId,
        organizerId,
        roleIds,
        eventId,
        error: error,
      });
      throw error;
    }
  }

  /**
   * Update a team member's roles
   * @param userId - The user ID to update
   * @param organizerId - The organizer ID
   * @param roleIds - Array of role IDs to assign
   * @param eventId - Optional event ID
   * @returns The update result
   */
  export async function updateTeamMember({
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
    try {
      // Check if roles exist and belong to the organizer using query engine
      const roles = await db.query.organizerRolesTable.findMany({
        where: and(
          inArray(organizerRolesTable.id, roleIds),
          eq(organizerRolesTable.organizerId, organizerId),
        ),
      });

      if (roles.length !== roleIds.length) {
        throw new Error("One or more roles not found or do not belong to this organizer");
      }

      // Begin transaction to update team member roles
      const result = await db.transaction(async (tx) => {
        // First, delete all existing assignments for this user/organizer/event combination
        const whereConditions = [
          eq(organizerMembersTable.userId, userId),
          eq(organizerMembersTable.organizerId, organizerId),
        ];

        if (eventId) {
          whereConditions.push(eq(organizerMembersTable.eventId, eventId));
        } else {
          whereConditions.push(isNull(organizerMembersTable.eventId));
        }

        const deletedAssignments = await tx
          .delete(organizerMembersTable)
          .where(and(...whereConditions))
          .returning();

        // Then, create new assignments with the specified roles
        const newAssignments = roleIds.map((roleId) => ({
          userId,
          organizerId,
          roleId,
          eventId: eventId || null,
        }));

        const insertedAssignments = await tx
          .insert(organizerMembersTable)
          .values(newAssignments)
          .returning();

        return {
          deletedCount: deletedAssignments.length,
          newAssignments: insertedAssignments,
        };
      });

      logger.audit("Team member updated successfully", {
        module: "team",
        action: "service:updateTeamMember",
        userId,
        organizerId,
        roleIds,
        eventId,
        deletedCount: result.deletedCount,
        newAssignmentsCount: result.newAssignments.length,
      });

      return result;
    } catch (error) {
      logger.error("Error updating team member:", {
        module: "team",
        action: "service:updateTeamMember",
        userId,
        organizerId,
        roleIds,
        eventId,
        error: error,
      });
      throw error;
    }
  }

  /**
   * Get users with system admin permission for an organizer
   * @param organizerId - The organizer ID
   * @returns Array of users with system admin permission
   */
  export async function getUsersWithSystemAdminPermission(organizerId: string) {
    try {
      const systemAdmins = await db.query.organizerMembersTable.findMany({
        where: and(
          eq(organizerMembersTable.organizerId, organizerId),
          isNull(organizerMembersTable.eventId), // Only organizer-level roles
        ),
        with: {
          user: true,
          role: {
            with: {
              permissions: true,
            },
          },
        },
      });

      // Filter to only users with system admin permission
      return systemAdmins.filter((member) => {
        if (!member.role || member.role.state !== "active") return false;
        return member.role.permissions.some(
          (permission) =>
            permission.permissionKey === PermissionKey.SYSTEM_ADMIN &&
            permission.state === "active",
        );
      });
    } catch (error) {
      logger.error("Error getting users with system admin permission:", {
        module: "team",
        action: "service:getUsersWithSystemAdminPermission",
        organizerId,
        error: error,
      });
      throw error;
    }
  }

  /**
   * Remove a team member from an organizer
   * @param userId - The user ID to remove
   * @param organizerId - The organizer ID
   * @param eventId - Optional event ID
   * @returns The removal result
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
    try {
      const whereConditions = [
        eq(organizerMembersTable.userId, userId),
        eq(organizerMembersTable.organizerId, organizerId),
      ];

      if (eventId) {
        whereConditions.push(eq(organizerMembersTable.eventId, eventId));
      } else {
        whereConditions.push(isNull(organizerMembersTable.eventId));
      }

      const removedAssignments = await db
        .delete(organizerMembersTable)
        .where(and(...whereConditions))
        .returning();

      logger.audit("Team member removed successfully", {
        module: "team",
        action: "service:removeTeamMember",
        userId,
        organizerId,
        eventId,
        removedCount: removedAssignments.length,
      });

      return {
        removedAssignments,
        removedCount: removedAssignments.length,
      };
    } catch (error) {
      logger.error("Error removing team member:", {
        module: "team",
        action: "service:removeTeamMember",
        userId,
        organizerId,
        eventId,
        error: error,
      });
      throw error;
    }
  }

  /**
   * Get user roles for a specific organizer
   * @param userId - The user ID
   * @param organizerId - The organizer ID
   * @param eventId - Optional event ID
   * @returns Array of user roles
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
    try {
      const whereConditions = [
        eq(organizerMembersTable.userId, userId),
        eq(organizerMembersTable.organizerId, organizerId),
      ];

      if (eventId) {
        whereConditions.push(eq(organizerMembersTable.eventId, eventId));
      } else {
        whereConditions.push(isNull(organizerMembersTable.eventId));
      }

      // Use Drizzle's query engine with relations
      const userRoles = await db.query.organizerMembersTable.findMany({
        where: and(...whereConditions),
        with: {
          role: true,
        },
      });

      // Filter out inactive roles
      return userRoles.filter((member) => member.role && member.role.state === "active");
    } catch (error) {
      logger.error("Error getting user roles:", {
        module: "team",
        action: "service:getUserRoles",
        userId,
        organizerId,
        eventId,
        error: error,
      });
      throw error;
    }
  }

  /**
   * Remove role assignments from a user
   * @param userId - The user ID
   * @param organizerId - The organizer ID
   * @param roleId - Optional role ID to remove. If not provided, removes all roles.
   * @param eventId - Optional event ID. If provided, removes from that event. If not provided, removes from organizer level only.
   * @returns The removal result
   *
   * Behavior:
   * - If only userId is provided: removes ALL role assignments for that user in that organizer (both organizer-level and event-specific)
   * - If userId + roleId: removes that specific role from organizer level only
   * - If userId + eventId: removes all roles from that specific event
   * - If userId + roleId + eventId: removes that specific role from that specific event
   */
  export async function removeRoleAssignments({
    userId,
    organizerId,
    roleId,
    eventId,
  }: {
    userId: string;
    organizerId: string;
    roleId?: string;
    eventId?: string;
  }) {
    try {
      let removedAssignments: any[] = [];

      // Case 1: roleId provided and eventId provided - remove specific role from specific event
      if (roleId && eventId) {
        removedAssignments = await db
          .delete(organizerMembersTable)
          .where(
            and(
              eq(organizerMembersTable.userId, userId),
              eq(organizerMembersTable.organizerId, organizerId),
              eq(organizerMembersTable.eventId, eventId),
              eq(organizerMembersTable.roleId, roleId),
            ),
          )
          .returning();
      }
      // Case 2: roleId provided but no eventId - remove specific role from organizer level only
      else if (roleId && !eventId) {
        removedAssignments = await db
          .delete(organizerMembersTable)
          .where(
            and(
              eq(organizerMembersTable.userId, userId),
              eq(organizerMembersTable.organizerId, organizerId),
              isNull(organizerMembersTable.eventId),
              eq(organizerMembersTable.roleId, roleId),
            ),
          )
          .returning();
      }
      // Case 3: no roleId but eventId provided - remove all roles from specific event
      else if (!roleId && eventId) {
        removedAssignments = await db
          .delete(organizerMembersTable)
          .where(
            and(
              eq(organizerMembersTable.userId, userId),
              eq(organizerMembersTable.organizerId, organizerId),
              eq(organizerMembersTable.eventId, eventId),
            ),
          )
          .returning();
      }
      // Case 4: no roleId and no eventId - remove all roles from organizer (both organizer-level and event-specific)
      else if (!roleId && !eventId) {
        removedAssignments = await db
          .delete(organizerMembersTable)
          .where(
            and(
              eq(organizerMembersTable.userId, userId),
              eq(organizerMembersTable.organizerId, organizerId),
            ),
          )
          .returning();
      }
      // Default case (shouldn't happen with proper validation)
      else {
        removedAssignments = [];
      }

      logger.audit("Role assignments removed successfully", {
        module: "team",
        action: "service:removeRoleAssignments",
        userId,
        organizerId,
        roleId,
        eventId,
      });

      return {
        removedAssignments,
        removedCount: removedAssignments.length,
      };
    } catch (error) {
      logger.error("Error removing role assignments:", {
        module: "team",
        action: "service:removeRoleAssignments",
        userId,
        organizerId,
        roleId,
        eventId,
        error: error,
      });
      throw error;
    }
  }
}
