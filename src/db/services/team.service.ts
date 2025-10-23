import { db } from "@/db/connection";
import {
  organizerMembersTable,
  organizerMembersEventsTable,
  organizerRolesTable,
  userTable,
  type NewOrganizerMember,
  type DBTransaction,
  type UpdateOrganizerMember,
} from "@/db/schema";
import { eq, and, inArray, isNotNull, isNull } from "drizzle-orm";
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
    filterBy,
  }: {
    organizerId: string;
    eventId?: string;
    filterBy?: "team" | "payroll";
  }) {
    try {
      const organizer = await OrganizerService.getById(organizerId);

      // Get all active members of the organizer (parent table) - exclude deleted members
      const members = await db.query.organizerMembersTable.findMany({
        where: and(
          eq(organizerMembersTable.organizerId, organizerId),
          eq(organizerMembersTable.isActive, true),
          isNull(organizerMembersTable.deletedAt),
          filterBy === "team" ? eq(organizerMembersTable.isTeamMember, true) : undefined,
          filterBy === "payroll" ? eq(organizerMembersTable.isPayrollMember, true) : undefined,
        ),
        with: {
          user: true,
          role: true,
        },
      });

      const membersMap = new Map();

      // Process each member
      for (const member of members) {
        const userId = member.user.id;

        if (!membersMap.has(userId)) {
          membersMap.set(userId, {
            user: {
              id: member.user.id,
              firstName: member.firstName ?? member.user.firstName,
              lastName: member.lastName ?? member.user.lastName,
              email: member.email ?? member.user.email,
              phoneNumber: member.phone ?? member.user.phoneNumber,
              isOwner: organizer?.userId === member.user.id ? true : undefined,
            },
            roles: [],
            events: [],
            memberInfo: {
              id: member.id,
              phone: member.phone,
              email: member.email,
              name: member.firstName
                ? `${member.firstName} ${member.lastName || ""}`.trim()
                : undefined,
              description: member.description,
              isStripeOnboarded: member.isStripeOnboarded,
              isPayrollEnabled: member.isPayrollEnabled,
              lastPayoutDate: member.lastPayoutDate,
              createdAt: member.createdAt,
              updatedAt: member.updatedAt,
            },
          });
        }

        // Add organizer-level role if it's active
        if (member.role && member.role.state === "active") {
          const existingRoles = membersMap.get(userId).roles;
          const roleExists = existingRoles.some(
            (existingRole: any) => existingRole.id === member.role!.id,
          );
          if (!roleExists) {
            membersMap.get(userId).roles.push({
              id: member.role.id,
              name: member.role.name,
              description: member.role.description,
            });
          }
        }

        // Get event-specific assignments for this member
        const eventAssignments = await db.query.organizerMembersEventsTable.findMany({
          where: and(
            eq(organizerMembersEventsTable.userId, userId),
            eq(organizerMembersEventsTable.organizerId, organizerId),
            eventId ? eq(organizerMembersEventsTable.eventId, eventId) : undefined,
          ),
          with: {
            role: true,
            event: {
              columns: {
                id: true,
                name: true,
              },
            },
          },
        });

        // Process event assignments
        for (const assignment of eventAssignments) {
          // Find or create assignment for this event
          let eventAssignment = membersMap
            .get(userId)
            .events.find((a: any) => a.eventData?.id === assignment.eventId);

          if (!eventAssignment) {
            eventAssignment = {
              eventData: assignment.event
                ? {
                    id: assignment.event.id,
                    name: assignment.event.name,
                  }
                : null,
              roles: [],
              createdAt: assignment.createdAt,
              updatedAt: assignment.updatedAt,
            };
            membersMap.get(userId).events.push(eventAssignment);
          }

          // Add role to this event's roles if it's active
          if (assignment.role && assignment.role.state === "active") {
            const roleExists = eventAssignment.roles.some(
              (role: any) => role.id === assignment.role.id,
            );
            if (!roleExists) {
              eventAssignment.roles.push({
                id: assignment.role.id,
                name: assignment.role.name,
                description: assignment.role.description,
              });
            }
          }
        }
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

      // Check if user is already a member of this organizer
      const existingMember = await db.query.organizerMembersTable.findFirst({
        where: and(
          eq(organizerMembersTable.userId, user.id),
          eq(organizerMembersTable.organizerId, organizerId),
        ),
      });

      let memberRecord = existingMember;

      // If not a member, create the member record (parent table)
      if (!existingMember) {
        // Get a default role for the organizer (e.g., first available role)
        const defaultRole = await db.query.organizerRolesTable.findFirst({
          where: eq(organizerRolesTable.organizerId, organizerId),
        });

        if (!defaultRole) {
          throw new Error("No roles found for this organizer");
        }

        const [newMember] = await db
          .insert(organizerMembersTable)
          .values({
            userId: user.id,
            organizerId,
            roleId: defaultRole.id,
            phone: phoneNumber || "",
            email: user.email,
            firstName: user.firstName,
            lastName: user.lastName,
          })
          .returning();

        memberRecord = newMember;
      }

      // If eventId is provided, create event-specific assignments (child table)
      let eventAssignments: any[] = [];
      if (eventId) {
        // Get all available roles for this organizer
        const availableRoles = await db.query.organizerRolesTable.findMany({
          where: eq(organizerRolesTable.organizerId, organizerId),
        });

        // Check for existing event assignments
        const existingEventAssignments = await db.query.organizerMembersEventsTable.findMany({
          where: and(
            eq(organizerMembersEventsTable.userId, user.id),
            eq(organizerMembersEventsTable.organizerId, organizerId),
            eq(organizerMembersEventsTable.eventId, eventId),
          ),
        });

        const existingEventRoleIds = existingEventAssignments.map(
          (assignment) => assignment.roleId,
        );
        const newEventRoleIds = availableRoles
          .map((role) => role.id)
          .filter((roleId) => !existingEventRoleIds.includes(roleId));

        if (newEventRoleIds.length > 0) {
          const newEventAssignments = newEventRoleIds.map((roleId) => ({
            userId: user.id,
            organizerId,
            eventId,
            roleId,
          }));

          eventAssignments = await db
            .insert(organizerMembersEventsTable)
            .values(newEventAssignments)
            .returning();
        }
      }

      logger.audit("Team member added successfully", {
        module: "team",
        action: "service:addTeamMemberByPhone",
        userId: user.id,
        organizerId,
        eventId,
        memberCreated: !existingMember,
        eventAssignmentsCount: eventAssignments.length,
      });

      return {
        member: memberRecord,
        eventAssignments,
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

  export async function createTeamMember(payload: NewOrganizerMember) {
    try {
      // First, check if there's an existing deleted member for this user and organizer
      const existingDeletedMember = await db.query.organizerMembersTable.findFirst({
        where: and(
          eq(organizerMembersTable.userId, payload.userId),
          eq(organizerMembersTable.organizerId, payload.organizerId),
          isNotNull(organizerMembersTable.deletedAt),
        ),
      });

      let member;

      if (existingDeletedMember) {
        // Reactivate the deleted member instead of creating a new one
        [member] = await db
          .update(organizerMembersTable)
          .set({
            isActive: true,
            deletedAt: null,
            roleId: payload.roleId,
            firstName: payload.firstName,
            lastName: payload.lastName,
            email: payload.email,
            phone: payload.phone,
            description: payload.description,
            stripeAccountId: payload.stripeAccountId,
            isStripeOnboarded: payload.isStripeOnboarded,
            country: payload.country,
            currency: payload.currency,
            lastPayoutDate: payload.lastPayoutDate,
            isTeamMember: payload.isTeamMember,
            isPayrollEnabled: payload.isPayrollEnabled,
            isPayrollMember: payload.isPayrollMember,
            totalPayoutPaidAmount: payload.totalPayoutPaidAmount,
          })
          .where(eq(organizerMembersTable.id, existingDeletedMember.id))
          .returning();

        logger.audit("Team member reactivated successfully", {
          module: "team",
          action: "service:createTeamMember",
          member,
          payload,
          reactivatedFrom: existingDeletedMember.id,
        });
      } else {
        // Create a new member record
        [member] = await db.insert(organizerMembersTable).values(payload).returning();

        logger.audit("Team member created successfully", {
          module: "team",
          action: "service:createTeamMember",
          member,
          payload,
        });
      }

      return member;
    } catch (err) {
      logger.error("Error creating team member:", {
        module: "team",
        action: "service:createTeamMember",
        payload,
        error: err,
      });
      throw err;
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
        columns: { id: true, firstName: true, lastName: true, email: true, phoneNumber: true },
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

      // Check if user is already a member of this organizer (including deleted members)
      const existingMember = await db.query.organizerMembersTable.findFirst({
        where: and(
          eq(organizerMembersTable.userId, userId),
          eq(organizerMembersTable.organizerId, organizerId),
        ),
      });

      let memberRecord = existingMember;

      // If not a member or member is deleted, create/reactivate the member record (parent table)
      if (!existingMember || existingMember.deletedAt) {
        if (existingMember && existingMember.deletedAt) {
          // Reactivate the deleted member
          [memberRecord] = await db
            .update(organizerMembersTable)
            .set({
              isActive: true,
              deletedAt: null,
              roleId: roleIds[0], // Use first role as organizer-level role
              phone: user.phoneNumber || existingMember.phone,
              email: user.email || existingMember.email,
              firstName: user.firstName || existingMember.firstName,
              lastName: user.lastName || existingMember.lastName,
              updatedAt: new Date(),
            })
            .where(eq(organizerMembersTable.id, existingMember.id))
            .returning();
        } else {
          // Create a new member record
          [memberRecord] = await db
            .insert(organizerMembersTable)
            .values({
              userId,
              organizerId,
              roleId: roleIds[0], // Use first role as organizer-level role
              phone: user.phoneNumber || "",
              email: user.email,
              firstName: user.firstName,
              lastName: user.lastName,
            })
            .returning();
        }
      }

      // If eventId is provided, create event-specific assignments (child table)
      let eventAssignments: any[] = [];
      if (eventId) {
        // Check for existing event assignments
        const existingEventAssignments = await db.query.organizerMembersEventsTable.findMany({
          where: and(
            eq(organizerMembersEventsTable.userId, userId),
            eq(organizerMembersEventsTable.organizerId, organizerId),
            eq(organizerMembersEventsTable.eventId, eventId),
            inArray(organizerMembersEventsTable.roleId, roleIds),
          ),
        });

        const existingEventRoleIds = existingEventAssignments.map(
          (assignment) => assignment.roleId,
        );
        const newEventRoleIds = roleIds.filter((roleId) => !existingEventRoleIds.includes(roleId));

        if (newEventRoleIds.length > 0) {
          const newEventAssignments = newEventRoleIds.map((roleId) => ({
            userId,
            organizerId,
            eventId,
            roleId,
          }));

          eventAssignments = await db
            .insert(organizerMembersEventsTable)
            .values(newEventAssignments)
            .returning();
        }
      }

      logger.audit("Team member added successfully", {
        module: "team",
        action: "service:addTeamMember",
        userId,
        organizerId,
        roleIds,
        eventId,
        memberCreated: !existingMember,
        eventAssignmentsCount: eventAssignments.length,
      });

      return {
        member: memberRecord,
        eventAssignments,
        assignedRoles: eventAssignments.length,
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
   * Assign a team member to specific events (for Event Staff role)
   * @param memberId - The member ID to assign events to
   * @param organizerId - The organizer ID
   * @param eventIds - Array of event IDs to assign
   * @returns The assignment result
   */
  export async function assignMemberToEvents({
    memberId,
    organizerId,
    eventIds,
  }: {
    memberId: string;
    organizerId: string;
    eventIds: string[];
  }) {
    try {
      // Verify the member exists and is active (not deleted)
      const member = await db.query.organizerMembersTable.findFirst({
        where: and(
          eq(organizerMembersTable.id, memberId),
          eq(organizerMembersTable.organizerId, organizerId),
          eq(organizerMembersTable.isActive, true),
          eq(organizerMembersTable.isTeamMember, true),
          isNull(organizerMembersTable.deletedAt),
        ),
      });

      if (!member) {
        throw new Error("Member not found or not active");
      }

      // Get the Event Staff role
      const eventStaffRole = await db.query.organizerRolesTable.findFirst({
        where: and(
          eq(organizerRolesTable.organizerId, organizerId),
          eq(organizerRolesTable.name, "Event Staff"),
        ),
      });

      if (!eventStaffRole) {
        throw new Error("Event Staff role not found");
      }

      // Check for existing event assignments
      const existingAssignments = await db.query.organizerMembersEventsTable.findMany({
        where: and(
          eq(organizerMembersEventsTable.userId, member.userId),
          eq(organizerMembersEventsTable.organizerId, organizerId),
          inArray(organizerMembersEventsTable.eventId, eventIds),
          eq(organizerMembersEventsTable.roleId, eventStaffRole.id),
        ),
      });

      const existingEventIds = existingAssignments.map((assignment) => assignment.eventId);
      const newEventIds = eventIds.filter((eventId) => !existingEventIds.includes(eventId));

      if (newEventIds.length === 0) {
        return {
          message: "Member already assigned to all specified events",
          assignments: existingAssignments,
        };
      }

      // Create new event assignments
      const newAssignments = newEventIds.map((eventId) => ({
        userId: member.userId,
        organizerId: organizerId,
        eventId: eventId,
        roleId: eventStaffRole.id,
      }));

      const createdAssignments = await db
        .insert(organizerMembersEventsTable)
        .values(newAssignments)
        .returning();

      logger.audit("Member assigned to events successfully", {
        module: "team",
        action: "service:assignMemberToEvents",
        memberId,
        organizerId,
        eventIds: newEventIds,
        assignmentsCount: createdAssignments.length,
      });

      return {
        message: "Member assigned to events successfully",
        assignments: [...existingAssignments, ...createdAssignments],
        newAssignments: createdAssignments,
      };
    } catch (error) {
      logger.error("Error assigning member to events:", {
        module: "team",
        action: "service:assignMemberToEvents",
        memberId,
        organizerId,
        eventIds,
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
  export async function updateTeamMemberRoles({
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
        let deletedCount = 0;
        let newAssignments: any[] = [];

        if (eventId) {
          // Update event-specific assignments (child table)
          const deletedEventAssignments = await tx
            .delete(organizerMembersEventsTable)
            .where(
              and(
                eq(organizerMembersEventsTable.userId, userId),
                eq(organizerMembersEventsTable.organizerId, organizerId),
                eq(organizerMembersEventsTable.eventId, eventId),
              ),
            )
            .returning();

          deletedCount = deletedEventAssignments.length;

          // Create new event assignments
          const newEventAssignments = roleIds.map((roleId) => ({
            userId,
            organizerId,
            eventId,
            roleId,
          }));

          newAssignments = await tx
            .insert(organizerMembersEventsTable)
            .values(newEventAssignments)
            .returning();
        } else {
          // Update organizer-level role (parent table)
          const updatedMember = await tx
            .update(organizerMembersTable)
            .set({
              roleId: roleIds[0], // Use first role as organizer-level role
              updatedAt: new Date(),
            })
            .where(
              and(
                eq(organizerMembersTable.userId, userId),
                eq(organizerMembersTable.organizerId, organizerId),
              ),
            )
            .returning();

          deletedCount = updatedMember.length;
          newAssignments = updatedMember;
        }

        return {
          deletedCount,
          newAssignments,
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
          eq(organizerMembersTable.isActive, true), // Only active members
          eq(organizerMembersTable.isTeamMember, true), // Only team members
          isNull(organizerMembersTable.deletedAt), // Exclude deleted members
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
      let removedAssignments: any[] = [];

      if (eventId) {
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

        // Also remove all event-specific assignments
        const eventRemoved = await db
          .delete(organizerMembersEventsTable)
          .where(
            and(
              eq(organizerMembersEventsTable.userId, userId),
              eq(organizerMembersEventsTable.organizerId, organizerId),
            ),
          )
          .returning();

        removedAssignments = [...removedAssignments, ...organizerRemoved, ...eventRemoved];
      }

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
   * Remove a team member from RBAC by unassigning all roles and setting isTeamMember to false
   * This preserves the member in the payroll system while removing them from team access
   * @param memberId - The member ID to remove from team
   * @param organizerId - The organizer ID
   * @returns The removal result
   */
  export async function deleteTeamMember({
    memberId,
    organizerId,
  }: {
    memberId: string;
    organizerId: string;
  }) {
    try {
      let removedAssignments: any[] = [];

      // Begin transaction to ensure all operations succeed or fail together
      const result = await db.transaction(async (tx) => {
        // First, remove all event-specific role assignments (child table) using memberId
        const eventRemoved = await tx
          .delete(organizerMembersEventsTable)
          .where(
            and(
              eq(organizerMembersEventsTable.memberId, memberId),
              eq(organizerMembersEventsTable.organizerId, organizerId),
            ),
          )
          .returning();

        removedAssignments = [...removedAssignments, ...eventRemoved];

        // Then, remove the member from team/RBAC but keep them in payroll
        const organizerRemoved = await tx
          .update(organizerMembersTable)
          .set({
            isTeamMember: false,
            updatedAt: new Date(),
            roleId: null, // Unassign the organizer-level role
          })
          .where(
            and(
              eq(organizerMembersTable.id, memberId),
              eq(organizerMembersTable.organizerId, organizerId),
            ),
          )
          .returning();

        removedAssignments = [...removedAssignments, ...organizerRemoved];

        return {
          removedAssignments,
          removedCount: removedAssignments.length,
        };
      });

      logger.audit("Team member removed from RBAC successfully", {
        module: "team",
        action: "service:deleteTeamMember",
        memberId,
        organizerId,
        removedCount: result.removedCount,
      });

      return result;
    } catch (error) {
      logger.error("Error deleting team member:", {
        module: "team",
        action: "service:deleteTeamMember",
        memberId,
        organizerId,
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
      const roles: any[] = [];

      // Get organizer-level role (parent table) - exclude deleted members
      const memberRecord = await db.query.organizerMembersTable.findFirst({
        where: and(
          eq(organizerMembersTable.userId, userId),
          eq(organizerMembersTable.organizerId, organizerId),
          eq(organizerMembersTable.isActive, true),
          eq(organizerMembersTable.isTeamMember, true),
          isNull(organizerMembersTable.deletedAt),
        ),
        with: {
          role: true,
        },
      });

      if (memberRecord && memberRecord.role && memberRecord.role.state === "active") {
        roles.push(memberRecord);
      }

      // If eventId is provided, also get event-specific roles
      if (eventId) {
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
          .forEach((assignment) => roles.push(assignment));
      }

      return roles;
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
        const eventRemoved = await db
          .delete(organizerMembersEventsTable)
          .where(
            and(
              eq(organizerMembersEventsTable.userId, userId),
              eq(organizerMembersEventsTable.organizerId, organizerId),
              eq(organizerMembersEventsTable.eventId, eventId),
              eq(organizerMembersEventsTable.roleId, roleId),
            ),
          )
          .returning();
        removedAssignments = [...removedAssignments, ...eventRemoved];
      }
      // Case 2: roleId provided but no eventId - remove specific role from organizer level only
      else if (roleId && !eventId) {
        const organizerRemoved = await db
          .update(organizerMembersTable)
          .set({
            isActive: false, // Deactivate member instead of removing roleId
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(organizerMembersTable.userId, userId),
              eq(organizerMembersTable.organizerId, organizerId),
              eq(organizerMembersTable.roleId, roleId),
            ),
          )
          .returning();
        removedAssignments = [...removedAssignments, ...organizerRemoved];
      }
      // Case 3: no roleId but eventId provided - remove all roles from specific event
      else if (!roleId && eventId) {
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
      }
      // Case 4: no roleId and no eventId - remove all roles from organizer (both organizer-level and event-specific)
      else if (!roleId && !eventId) {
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

  /**
   * Assign organizer-level roles to an existing team member by member ID
   * @param memberId - The member ID to assign roles to
   * @param organizerId - The organizer ID
   * @param roleIds - Array of role IDs to assign
   * @returns The assignment result
   */
  export async function assignOrganizerLevelRoles(
    {
      memberId,
      organizerId,
      roleIds,
    }: {
      memberId: string;
      organizerId: string;
      roleIds: string[];
    },
    options?: {
      tx?: DBTransaction;
    },
  ) {
    const queryBuilder = options?.tx ?? db;

    try {
      // Verify the member exists and is active
      const member = await queryBuilder.query.organizerMembersTable.findFirst({
        where: and(
          eq(organizerMembersTable.id, memberId),
          eq(organizerMembersTable.organizerId, organizerId),
          eq(organizerMembersTable.isActive, true),
          eq(organizerMembersTable.isTeamMember, true),
          isNull(organizerMembersTable.deletedAt),
        ),
        with: {
          user: true,
        },
      });

      if (!member) {
        throw new Error("Member not found");
      }

      // Check if roles exist and belong to the organizer
      const roles = await queryBuilder.query.organizerRolesTable.findMany({
        where: and(
          inArray(organizerRolesTable.id, roleIds),
          eq(organizerRolesTable.organizerId, organizerId),
        ),
      });

      if (roles.length !== roleIds.length) {
        throw new Error("One or more roles not found or do not belong to this organizer");
      }

      // For organizer-level roles, we update the member's roleId field
      // Note: This assumes one primary role per member at organizer level
      // If multiple roles are provided, we use the first one
      const primaryRoleId = roleIds[0];

      const updatedMember = await queryBuilder
        .update(organizerMembersTable)
        .set({
          roleId: primaryRoleId,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(organizerMembersTable.id, memberId),
            eq(organizerMembersTable.organizerId, organizerId),
          ),
        )
        .returning();

      const result = {
        member: updatedMember[0],
        assignedRoles: 1, // Only one organizer-level role can be assigned
      };

      logger.audit("Organizer-level roles assigned to member successfully", {
        module: "team",
        action: "service:assignOrganizerLevelRoles",
        memberId,
        organizerId,
        roleIds,
        primaryRoleId,
        assignedRolesCount: result.assignedRoles,
      });

      return result;
    } catch (error) {
      logger.error("Error assigning organizer-level roles to member:", {
        module: "team",
        action: "service:assignOrganizerLevelRoles",
        memberId,
        organizerId,
        roleIds,
        error: error,
      });
      throw error;
    }
  }

  /**
   * Assign roles to an existing team member by member ID for a specific event
   * @param memberId - The member ID to assign roles to
   * @param organizerId - The organizer ID
   * @param eventId - The event ID to assign roles to
   * @param roleIds - Array of role IDs to assign
   * @returns The assignment result
   */
  export async function assignRolesToMember(
    {
      memberId,
      organizerId,
      eventId,
      roleIds,
    }: {
      memberId: string;
      organizerId: string;
      eventId: string;
      roleIds: string[];
    },
    options?: {
      tx?: DBTransaction;
    },
  ) {
    const queryBuilder = options?.tx ?? db;

    try {
      // Verify the member exists and is active
      const member = await queryBuilder.query.organizerMembersTable.findFirst({
        where: and(
          eq(organizerMembersTable.id, memberId),
          eq(organizerMembersTable.organizerId, organizerId),
          eq(organizerMembersTable.isActive, true),
          eq(organizerMembersTable.isTeamMember, true),
          isNull(organizerMembersTable.deletedAt),
        ),
        with: {
          user: true,
        },
      });

      if (!member) {
        throw new Error("Member not found");
      }

      // Check if roles exist and belong to the organizer
      const roles = await queryBuilder.query.organizerRolesTable.findMany({
        where: and(
          inArray(organizerRolesTable.id, roleIds),
          eq(organizerRolesTable.organizerId, organizerId),
        ),
      });

      if (roles.length !== roleIds.length) {
        throw new Error("One or more roles not found or do not belong to this organizer");
      }

      // Check for existing assignments to prevent duplicates
      const existingAssignments = await queryBuilder.query.organizerMembersEventsTable.findMany({
        where: and(
          eq(organizerMembersEventsTable.userId, member.userId),
          eq(organizerMembersEventsTable.organizerId, organizerId),
          eq(organizerMembersEventsTable.eventId, eventId),
          inArray(organizerMembersEventsTable.roleId, roleIds),
        ),
      });

      // Filter out already assigned roles
      const existingRoleIds = existingAssignments.map((assignment) => assignment.roleId);
      const newRoleIds = roleIds.filter((roleId) => !existingRoleIds.includes(roleId));

      if (newRoleIds.length === 0) {
        // All roles already assigned, return existing assignments
        return {
          member,
          eventAssignments: existingAssignments,
          assignedRoles: existingAssignments.length,
        };
      }

      // Create new event-specific assignments (child table)
      const newEventAssignments = newRoleIds.map((roleId) => ({
        userId: member.userId,
        organizerId,
        memberId,
        eventId,
        roleId,
      }));

      const createdAssignments = await queryBuilder
        .insert(organizerMembersEventsTable)
        .values(newEventAssignments)
        .returning();

      // Combine existing and new assignments
      const allAssignments = [...existingAssignments, ...createdAssignments];

      const result = {
        member,
        eventAssignments: allAssignments,
        assignedRoles: allAssignments.length,
      };

      logger.audit("Roles assigned to member successfully", {
        module: "team",
        action: "service:assignRolesToMember",
        memberId,
        organizerId,
        eventId,
        roleIds,
        assignedRolesCount: result.assignedRoles,
      });

      return result;
    } catch (error) {
      logger.error("Error assigning roles to member:", {
        module: "team",
        action: "service:assignRolesToMember",
        memberId,
        organizerId,
        eventId,
        roleIds,
        error: error,
      });
      throw error;
    }
  }

  /**
   * Get a member by ID and organizer ID
   * @param memberId - The member ID
   * @param organizerId - The organizer ID
   * @returns The member record
   */
  export async function getMemberById(memberId: string, organizerId: string) {
    try {
      const member = await db.query.organizerMembersTable.findFirst({
        where: and(
          eq(organizerMembersTable.id, memberId),
          eq(organizerMembersTable.organizerId, organizerId),
          eq(organizerMembersTable.isActive, true),
          isNull(organizerMembersTable.deletedAt),
        ),
        with: {
          user: true,
          role: true,
        },
      });

      return member;
    } catch (error) {
      logger.error("Error getting member by ID:", {
        module: "team",
        action: "service:getMemberById",
        memberId,
        organizerId,
        error: error,
      });
      throw error;
    }
  }

  /**
   * Remove role assignments from a member by member ID
   * @param memberId - The member ID
   * @param organizerId - The organizer ID
   * @param roleId - Optional role ID to remove. If not provided, removes all roles.
   * @param eventId - Optional event ID. If provided, removes from that event. If not provided, removes from organizer level only.
   * @returns The removal result
   *
   * Behavior:
   * - If only memberId is provided: removes ALL role assignments for that member in that organizer (both organizer-level and event-specific)
   * - If memberId + roleId: removes that specific role from organizer level only
   * - If memberId + eventId: removes all roles from that specific event
   * - If memberId + roleId + eventId: removes that specific role from that specific event
   */
  export async function removeRoleAssignmentsByMemberId({
    memberId,
    organizerId,
    roleId,
    eventId,
  }: {
    memberId: string;
    organizerId: string;
    roleId?: string;
    eventId?: string;
  }) {
    try {
      // First, get the member to get the userId
      const member = await getMemberById(memberId, organizerId);
      if (!member) {
        throw new Error("Member not found");
      }

      let removedAssignments: any[] = [];

      // Case 1: roleId provided and eventId provided - remove specific role from specific event
      if (roleId && eventId) {
        const eventRemoved = await db
          .delete(organizerMembersEventsTable)
          .where(
            and(
              eq(organizerMembersEventsTable.userId, member.userId),
              eq(organizerMembersEventsTable.organizerId, organizerId),
              eq(organizerMembersEventsTable.eventId, eventId),
              eq(organizerMembersEventsTable.roleId, roleId),
            ),
          )
          .returning();
        removedAssignments = [...removedAssignments, ...eventRemoved];
      }
      // Case 2: roleId provided but no eventId - remove specific role from organizer level only
      else if (roleId && !eventId) {
        // Check if the member's organizer-level role matches the roleId to remove
        if (member.roleId === roleId) {
          const organizerRemoved = await db
            .update(organizerMembersTable)
            .set({
              roleId: null, // Remove the organizer-level role
              updatedAt: new Date(),
            })
            .where(
              and(
                eq(organizerMembersTable.id, memberId),
                eq(organizerMembersTable.organizerId, organizerId),
              ),
            )
            .returning();
          removedAssignments = [...removedAssignments, ...organizerRemoved];
        }
      }
      // Case 3: no roleId but eventId provided - remove all roles from specific event
      else if (!roleId && eventId) {
        const eventRemoved = await db
          .delete(organizerMembersEventsTable)
          .where(
            and(
              eq(organizerMembersEventsTable.userId, member.userId),
              eq(organizerMembersEventsTable.organizerId, organizerId),
              eq(organizerMembersEventsTable.eventId, eventId),
            ),
          )
          .returning();
        removedAssignments = [...removedAssignments, ...eventRemoved];
      }
      // Case 4: no roleId and no eventId - remove all roles from organizer (both organizer-level and event-specific)
      else if (!roleId && !eventId) {
        // Remove all event-specific assignments
        const eventRemoved = await db
          .delete(organizerMembersEventsTable)
          .where(
            and(
              eq(organizerMembersEventsTable.userId, member.userId),
              eq(organizerMembersEventsTable.organizerId, organizerId),
            ),
          )
          .returning();

        // Remove organizer-level role
        const organizerRemoved = await db
          .update(organizerMembersTable)
          .set({
            roleId: null,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(organizerMembersTable.id, memberId),
              eq(organizerMembersTable.organizerId, organizerId),
            ),
          )
          .returning();

        removedAssignments = [...removedAssignments, ...eventRemoved, ...organizerRemoved];
      }

      logger.audit("Role assignments removed successfully", {
        module: "team",
        action: "service:removeRoleAssignmentsByMemberId",
        memberId,
        organizerId,
        roleId,
        eventId,
        removedCount: removedAssignments.length,
      });

      return {
        removedAssignments,
        removedCount: removedAssignments.length,
      };
    } catch (error) {
      logger.error("Error removing role assignments by member ID:", {
        module: "team",
        action: "service:removeRoleAssignmentsByMemberId",
        memberId,
        organizerId,
        roleId,
        eventId,
        error: error,
      });
      throw error;
    }
  }

  export async function getByOrganizerIdAndUserId(
    organizerId: string,
    userId: string,
    options?: {
      tx?: DBTransaction;
    },
  ) {
    const queryBuilder = options?.tx ?? db;

    return await queryBuilder.query.organizerMembersTable.findFirst({
      where: and(
        eq(organizerMembersTable.organizerId, organizerId),
        eq(organizerMembersTable.userId, userId),
      ),
    });
  }

  export async function getByOrganizerIdAndPhoneNumber(
    organizerId: string,
    phoneNumber: string,
    options?: {
      tx?: DBTransaction;
    },
  ) {
    const queryBuilder = options?.tx ?? db;

    return await queryBuilder.query.organizerMembersTable.findFirst({
      where: and(
        eq(organizerMembersTable.organizerId, organizerId),
        eq(organizerMembersTable.phone, phoneNumber),
      ),
    });
  }

  export async function getByOrganizerIdAndMemberId(
    organizerId: string,
    memberId: string,
    options?: {
      tx?: DBTransaction;
    },
  ) {
    const queryBuilder = options?.tx ?? db;

    return await queryBuilder.query.organizerMembersTable.findFirst({
      where: and(
        eq(organizerMembersTable.organizerId, organizerId),
        eq(organizerMembersTable.id, memberId),
        eq(organizerMembersTable.isActive, true),
        isNull(organizerMembersTable.deletedAt),
      ),
    });
  }

  export async function updateById(
    memberId: string,
    payload: UpdateOrganizerMember,
    options?: {
      tx?: DBTransaction;
    },
  ) {
    const queryBuilder = options?.tx ?? db;

    try {
      const [updatedMember] = await queryBuilder
        .update(organizerMembersTable)
        .set({ ...payload, updatedAt: new Date() })
        .where(eq(organizerMembersTable.id, memberId))
        .returning();

      logger.audit("Team member updated", {
        module: "team",
        action: "service:updateById",
        memberId,
        payload,
      });

      return updatedMember;
    } catch (error) {
      logger.error("Error updating team member by ID:", {
        module: "team",
        action: "service:updateById",
        memberId,
        payload,
        error: error,
      });
      throw error;
    }
  }
}
