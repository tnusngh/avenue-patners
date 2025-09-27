import { db } from "@/db/connection";
import { organizerMembersTable } from "@/db/schema/organizer/organizer_members.db";
import { eq, and } from "drizzle-orm";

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
}
