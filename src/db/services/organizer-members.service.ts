import { db } from "@/db/connection";
import { organizerMembersTable } from "@/db/schema/organizer/organizer_members.db";
import { eq, and } from "drizzle-orm";
import logger from "@/lib/logger";

export namespace OrganizerMemberService {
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

  /**
   * Get organizer member by Stripe account ID
   * @param stripeAccountId - The Stripe account ID
   * @returns The organizer member object
   */
  export async function getByStripeAccountId(stripeAccountId: string) {
    try {
      const member = await db
        .select()
        .from(organizerMembersTable)
        .where(eq(organizerMembersTable.stripeAccountId, stripeAccountId))
        .limit(1);

      return member[0] || null;
    } catch (err) {
      logger.error("Error getting organizer member by Stripe account ID:", {
        module: "payroll",
        action: "service:getByStripeAccountId",
        stripeAccountId,
        error: err,
      });

      throw err;
    }
  }

  /**
   * Mark an organizer member as onboarded
   * @param stripeAccountId - The Stripe account ID of the member
   */
  export async function markAsOnboarded(stripeAccountId: string) {
    try {
      const updatedMember = await db
        .update(organizerMembersTable)
        .set({ isStripeOnboarded: true })
        .where(eq(organizerMembersTable.stripeAccountId, stripeAccountId))
        .returning();

      if (updatedMember.length > 0) {
        logger.audit(`Organizer member marked as onboarded: ${updatedMember[0].id}`, {
          module: "payroll",
          action: "service:markAsOnboarded",
          memberId: updatedMember[0].id,
          stripeAccountId,
        });
      }

      return updatedMember;
    } catch (error) {
      logger.error("Error marking organizer member as onboarded:", {
        module: "payroll",
        action: "service:markAsOnboarded",
        stripeAccountId,
        error: error instanceof Error ? error.message : "Unknown error",
      });
      throw error;
    }
  }
}
