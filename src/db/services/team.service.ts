import { db } from "@/db/connection";
import { organizerMembersTable, organizerRolesTable, userTable } from "@/db/schema";
import { eq, and, isNull, inArray } from "drizzle-orm";
import logger from "@/lib/logger";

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
  }: {
    organizerId: string;
    eventId?: string;
  }) {
    try {
      // Build where clause
      const whereClauses = [
        eq(organizerMembersTable.organizerId, organizerId),
        eq(organizerMembersTable.isActive, true),
      ];

      // If eventId is provided, filter to that specific event
      // If eventId is not provided, show all members (both organizer-level and event-specific)
      if (eventId) {
        whereClauses.push(eq(organizerMembersTable.eventId, eventId));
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

      // Group by user, aggregate roles and assignments
      const membersMap = new Map();
      for (const row of rows) {
        const userId = row.user.id;
        if (!membersMap.has(userId)) {
          membersMap.set(userId, {
            user: row.user,
            roles: [],
            assignments: [],
          });
        }

        // Add role if it's active
        if (row.role && row.role.state === "active") {
          membersMap.get(userId).roles.push(row.role);
        }

        // Add assignment with event information
        const assignment = {
          id: row.id,
          roleId: row.roleId,
          eventId: row.eventId,
          event: row.event,
          isActive: row.isActive,
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
        };
        membersMap.get(userId).assignments.push(assignment);
      }

      return Array.from(membersMap.values());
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
        eq(organizerMembersTable.isActive, true),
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

      if (newRoleIds.length === 0) {
        return {
          assignments: [],
          skippedRoles: existingRoleIds.length,
          message: "User is already assigned to all specified roles",
        };
      }

      // Create new team member assignments
      const newAssignments = newRoleIds.map((roleId) => ({
        userId,
        organizerId,
        roleId,
        eventId: eventId || null,
        isActive: true,
      }));

      const insertedAssignments = await db
        .insert(organizerMembersTable)
        .values(newAssignments)
        .returning();

      logger.info("Team member added successfully", {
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
        // First, deactivate all existing assignments for this user/organizer/event combination
        const whereConditions = [
          eq(organizerMembersTable.userId, userId),
          eq(organizerMembersTable.organizerId, organizerId),
          eq(organizerMembersTable.isActive, true),
        ];

        if (eventId) {
          whereConditions.push(eq(organizerMembersTable.eventId, eventId));
        } else {
          whereConditions.push(isNull(organizerMembersTable.eventId));
        }

        const deactivatedAssignments = await tx
          .update(organizerMembersTable)
          .set({ isActive: false, updatedAt: new Date() })
          .where(and(...whereConditions))
          .returning();

        // Then, create new assignments with the specified roles
        const newAssignments = roleIds.map((roleId) => ({
          userId,
          organizerId,
          roleId,
          eventId: eventId || null,
          isActive: true,
        }));

        const insertedAssignments = await tx
          .insert(organizerMembersTable)
          .values(newAssignments)
          .returning();

        return {
          deactivatedCount: deactivatedAssignments.length,
          newAssignments: insertedAssignments,
        };
      });

      logger.info("Team member updated successfully", {
        module: "team",
        action: "service:updateTeamMember",
        userId,
        organizerId,
        roleIds,
        eventId,
        deactivatedCount: result.deactivatedCount,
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
        eq(organizerMembersTable.isActive, true),
      ];

      if (eventId) {
        whereConditions.push(eq(organizerMembersTable.eventId, eventId));
      } else {
        whereConditions.push(isNull(organizerMembersTable.eventId));
      }

      const removedAssignments = await db
        .update(organizerMembersTable)
        .set({ isActive: false, updatedAt: new Date() })
        .where(and(...whereConditions))
        .returning();

      logger.info("Team member removed successfully", {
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
        eq(organizerMembersTable.isActive, true),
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
   * Remove specific role assignments from a user
   * @param userId - The user ID
   * @param organizerId - The organizer ID
   * @param roleIds - Array of role IDs to remove
   * @param eventId - Optional event ID
   * @returns The removal result
   */
  export async function removeRoleAssignments({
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
      const whereConditions = [
        eq(organizerMembersTable.userId, userId),
        eq(organizerMembersTable.organizerId, organizerId),
        inArray(organizerMembersTable.roleId, roleIds),
        eq(organizerMembersTable.isActive, true),
      ];

      if (eventId) {
        whereConditions.push(eq(organizerMembersTable.eventId, eventId));
      } else {
        whereConditions.push(isNull(organizerMembersTable.eventId));
      }

      const removedAssignments = await db
        .update(organizerMembersTable)
        .set({ isActive: false, updatedAt: new Date() })
        .where(and(...whereConditions))
        .returning();

      logger.info("Role assignments removed successfully", {
        module: "team",
        action: "service:removeRoleAssignments",
        userId,
        organizerId,
        roleIds,
        eventId,
        removedCount: removedAssignments.length,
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
        roleIds,
        eventId,
        error: error,
      });
      throw error;
    }
  }
}
