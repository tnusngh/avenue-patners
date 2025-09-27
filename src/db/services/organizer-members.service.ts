import { db } from "@/db/connection";
import { organizerMembersTable } from "@/db/schema/organizer/organizer_members.db";
import { organizerRolesTable } from "@/db/schema/organizer/organizer_roles.db";
import { eq, and, isNull } from "drizzle-orm";
import logger from "@/lib/logger";

export namespace OrganizerMemberService {
  /**
   * Create or update a member in the organizer (parent table)
   * This creates a single member record per user per organizer
   */
  export async function createOrUpdateMember({
    userId,
    organizerId,
    roleId,
    phone,
    email,
    name,
    description,
  }: {
    userId: string;
    organizerId: string;
    roleId: string;
    phone?: string;
    email?: string;
    name?: string;
    description?: string;
  }) {
    // Validate user exists
    const user = await db.query.userTable.findFirst({ where: (u, { eq }) => eq(u.id, userId) });
    if (!user) throw new Error("User not found");

    // Validate role exists and belongs to organizer
    const role = await db.query.organizerRolesTable.findFirst({
      where: and(
        eq(organizerRolesTable.id, roleId),
        eq(organizerRolesTable.organizerId, organizerId),
      ),
    });
    if (!role) throw new Error("Role not found for this organizer");

    // Check if member already exists
    const existingMember = await db.query.organizerMembersTable.findFirst({
      where: and(
        eq(organizerMembersTable.userId, userId),
        eq(organizerMembersTable.organizerId, organizerId),
      ),
    });

    if (existingMember) {
      // Update existing member
      const updatedMember = await db
        .update(organizerMembersTable)
        .set({
          roleId,
          phone: phone || existingMember.phone,
          email: email || existingMember.email,
          name: name || existingMember.name,
          description: description || existingMember.description,
          updatedAt: new Date(),
        })
        .where(eq(organizerMembersTable.id, existingMember.id))
        .returning();

      logger.audit("Organizer member updated", {
        module: "organizer",
        action: "service:createOrUpdateMember",
        userId,
        organizerId,
        roleId,
        memberId: updatedMember[0].id,
      });

      return updatedMember[0];
    } else {
      // Create new member
      const newMember = await db
        .insert(organizerMembersTable)
        .values({
          userId,
          organizerId,
          roleId,
          phone: phone || "",
          email: email || user.email,
          name: name || `${user.firstName} ${user.lastName || ""}`.trim(),
          description: description || "",
        })
        .returning();

      logger.audit("Organizer member created", {
        module: "organizer",
        action: "service:createOrUpdateMember",
        userId,
        organizerId,
        roleId,
        memberId: newMember[0].id,
      });

      return newMember[0];
    }
  }

  /**
   * Get member by user and organizer
   */
  export async function getMemberByUserAndOrganizer(userId: string, organizerId: string) {
    return await db.query.organizerMembersTable.findFirst({
      where: and(
        eq(organizerMembersTable.userId, userId),
        eq(organizerMembersTable.organizerId, organizerId),
        eq(organizerMembersTable.isActive, true),
      ),
      with: {
        user: true,
        role: true,
      },
    });
  }

  /**
   * Update member information
   */
  export async function updateMember(
    memberId: string,
    updates: {
      roleId?: string;
      phone?: string;
      email?: string;
      name?: string;
      description?: string;
      isStripeOnboarded?: boolean;
      stats?: any;
      lastPayoutDate?: Date;
    },
  ) {
    const updatedMember = await db
      .update(organizerMembersTable)
      .set({
        ...updates,
        updatedAt: new Date(),
      })
      .where(eq(organizerMembersTable.id, memberId))
      .returning();

    logger.audit("Organizer member updated", {
      module: "organizer",
      action: "service:updateMember",
      memberId,
      updates,
    });

    return updatedMember[0];
  }

  /**
   * Deactivate a member (soft delete)
   */
  export async function deactivateMember(memberId: string) {
    const deactivatedMember = await db
      .update(organizerMembersTable)
      .set({
        isActive: false,
        updatedAt: new Date(),
      })
      .where(eq(organizerMembersTable.id, memberId))
      .returning();

    logger.audit("Organizer member deactivated", {
      module: "organizer",
      action: "service:deactivateMember",
      memberId,
    });

    return deactivatedMember[0];
  }

  /**
   * Get all active members for an organizer
   */
  export async function getMembersByOrganizerId(organizerId: string) {
    return await db.query.organizerMembersTable.findMany({
      where: and(
        eq(organizerMembersTable.organizerId, organizerId),
        eq(organizerMembersTable.isActive, true),
        isNull(organizerMembersTable.deletedAt),
      ),
      with: {
        user: true,
        role: true,
      },
    });
  }

  /**
   * Get user IDs by organizer ID (for backward compatibility)
   */
  export async function getUserIdsByOrganizerId(organizerId: string): Promise<string[]> {
    const members = await db
      .select({ userId: organizerMembersTable.userId })
      .from(organizerMembersTable)
      .where(
        and(
          eq(organizerMembersTable.organizerId, organizerId),
          eq(organizerMembersTable.isActive, true),
        ),
      );

    return members.map((m) => m.userId);
  }
}
