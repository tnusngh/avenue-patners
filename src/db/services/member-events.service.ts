import { db } from "@/db/connection";
import { organizerMembersEventsTable } from "@/db/schema/organizer/organizer_members_events.db";
import { organizerRolesTable } from "@/db/schema/organizer/organizer_roles.db";
import { eq, and, inArray } from "drizzle-orm";
import logger from "@/lib/logger";

export namespace MemberEventsService {
  /**
   * Assign roles to a member for a specific event
   */
  export async function assignRolesToEvent({
    userId,
    organizerId,
    eventId,
    roleIds,
  }: {
    userId: string;
    organizerId: string;
    eventId: string;
    roleIds: string[];
  }) {
    // Validate roles exist and belong to organizer
    const roles = await db.query.organizerRolesTable.findMany({
      where: and(
        inArray(organizerRolesTable.id, roleIds),
        eq(organizerRolesTable.organizerId, organizerId),
      ),
    });

    if (roles.length !== roleIds.length) {
      throw new Error("One or more roles not found for this organizer");
    }

    // Check for existing assignments to avoid duplicates
    const existingAssignments = await db.query.organizerMembersEventsTable.findMany({
      where: and(
        eq(organizerMembersEventsTable.userId, userId),
        eq(organizerMembersEventsTable.organizerId, organizerId),
        eq(organizerMembersEventsTable.eventId, eventId),
        inArray(organizerMembersEventsTable.roleId, roleIds),
      ),
    });

    const existingRoleIds = new Set(existingAssignments.map((assignment) => assignment.roleId));
    const newRoleIds = roleIds.filter((roleId) => !existingRoleIds.has(roleId));

    if (newRoleIds.length === 0) {
      return {
        assignments: existingAssignments,
        skippedRoles: existingRoleIds.size,
        message: "User is already assigned to all specified roles for this event",
      };
    }

    // Create new event assignments
    const newAssignments = newRoleIds.map((roleId) => ({
      userId,
      organizerId,
      eventId,
      roleId,
    }));

    const insertedAssignments = await db
      .insert(organizerMembersEventsTable)
      .values(newAssignments)
      .returning();

    logger.audit("Event roles assigned successfully", {
      module: "organizer",
      action: "service:assignRolesToEvent",
      userId,
      organizerId,
      eventId,
      roleIds: newRoleIds,
      assignedCount: insertedAssignments.length,
    });

    return {
      assignments: [...existingAssignments, ...insertedAssignments],
      skippedRoles: existingRoleIds.size,
      assignedRoles: newRoleIds.length,
    };
  }

  /**
   * Remove roles from a member for a specific event
   */
  export async function removeRolesFromEvent({
    userId,
    organizerId,
    eventId,
    roleIds,
  }: {
    userId: string;
    organizerId: string;
    eventId: string;
    roleIds?: string[]; // If not provided, removes all roles for this event
  }) {
    const whereConditions = [
      eq(organizerMembersEventsTable.userId, userId),
      eq(organizerMembersEventsTable.organizerId, organizerId),
      eq(organizerMembersEventsTable.eventId, eventId),
    ];

    if (roleIds && roleIds.length > 0) {
      whereConditions.push(inArray(organizerMembersEventsTable.roleId, roleIds));
    }

    const removedAssignments = await db
      .delete(organizerMembersEventsTable)
      .where(and(...whereConditions))
      .returning();

    logger.audit("Event roles removed successfully", {
      module: "organizer",
      action: "service:removeRolesFromEvent",
      userId,
      organizerId,
      eventId,
      roleIds,
      removedCount: removedAssignments.length,
    });

    return {
      removedAssignments,
      removedCount: removedAssignments.length,
    };
  }

  /**
   * Update roles for a member for a specific event
   */
  export async function updateEventRoles({
    userId,
    organizerId,
    eventId,
    roleIds,
  }: {
    userId: string;
    organizerId: string;
    eventId: string;
    roleIds: string[];
  }) {
    // Validate roles exist and belong to organizer
    const roles = await db.query.organizerRolesTable.findMany({
      where: and(
        inArray(organizerRolesTable.id, roleIds),
        eq(organizerRolesTable.organizerId, organizerId),
      ),
    });

    if (roles.length !== roleIds.length) {
      throw new Error("One or more roles not found for this organizer");
    }

    // Use transaction to ensure atomicity
    const result = await db.transaction(async (tx) => {
      // First, remove all existing assignments for this user/event
      const deletedAssignments = await tx
        .delete(organizerMembersEventsTable)
        .where(
          and(
            eq(organizerMembersEventsTable.userId, userId),
            eq(organizerMembersEventsTable.organizerId, organizerId),
            eq(organizerMembersEventsTable.eventId, eventId),
          ),
        )
        .returning();

      // Then, create new assignments with the specified roles
      const newAssignments = roleIds.map((roleId) => ({
        userId,
        organizerId,
        eventId,
        roleId,
      }));

      const insertedAssignments = await tx
        .insert(organizerMembersEventsTable)
        .values(newAssignments)
        .returning();

      return {
        deletedCount: deletedAssignments.length,
        newAssignments: insertedAssignments,
      };
    });

    logger.audit("Event roles updated successfully", {
      module: "organizer",
      action: "service:updateEventRoles",
      userId,
      organizerId,
      eventId,
      roleIds,
      deletedCount: result.deletedCount,
      newAssignmentsCount: result.newAssignments.length,
    });

    return result;
  }

  /**
   * Get all event assignments for a member
   */
  export async function getMemberEventAssignments({
    userId,
    organizerId,
    eventId,
  }: {
    userId: string;
    organizerId: string;
    eventId?: string;
  }) {
    const whereConditions = [
      eq(organizerMembersEventsTable.userId, userId),
      eq(organizerMembersEventsTable.organizerId, organizerId),
    ];

    if (eventId) {
      whereConditions.push(eq(organizerMembersEventsTable.eventId, eventId));
    }

    return await db.query.organizerMembersEventsTable.findMany({
      where: and(...whereConditions),
      with: {
        role: true,
        event: true,
      },
    });
  }

  /**
   * Get all members assigned to a specific event
   */
  export async function getEventMembers({
    organizerId,
    eventId,
  }: {
    organizerId: string;
    eventId: string;
  }) {
    return await db.query.organizerMembersEventsTable.findMany({
      where: and(
        eq(organizerMembersEventsTable.organizerId, organizerId),
        eq(organizerMembersEventsTable.eventId, eventId),
      ),
      with: {
        user: true,
        role: true,
        event: true,
      },
    });
  }

  /**
   * Remove all event assignments for a member
   */
  export async function removeAllEventAssignments({
    userId,
    organizerId,
  }: {
    userId: string;
    organizerId: string;
  }) {
    const removedAssignments = await db
      .delete(organizerMembersEventsTable)
      .where(
        and(
          eq(organizerMembersEventsTable.userId, userId),
          eq(organizerMembersEventsTable.organizerId, organizerId),
        ),
      )
      .returning();

    logger.audit("All event assignments removed", {
      module: "organizer",
      action: "service:removeAllEventAssignments",
      userId,
      organizerId,
      removedCount: removedAssignments.length,
    });

    return {
      removedAssignments,
      removedCount: removedAssignments.length,
    };
  }

  /**
   * Get event assignments grouped by event
   */
  export async function getMemberEventAssignmentsGrouped({
    userId,
    organizerId,
  }: {
    userId: string;
    organizerId: string;
  }) {
    const assignments = await db.query.organizerMembersEventsTable.findMany({
      where: and(
        eq(organizerMembersEventsTable.userId, userId),
        eq(organizerMembersEventsTable.organizerId, organizerId),
      ),
      with: {
        role: true,
        event: true,
      },
    });

    // Group by event
    const groupedByEvent = new Map();

    for (const assignment of assignments) {
      const eventKey = assignment.eventId || "no-event";

      if (!groupedByEvent.has(eventKey)) {
        groupedByEvent.set(eventKey, {
          event: assignment.event,
          roles: [],
        });
      }

      if (assignment.role && assignment.role.state === "active") {
        groupedByEvent.get(eventKey).roles.push(assignment.role);
      }
    }

    return Array.from(groupedByEvent.values());
  }
}
