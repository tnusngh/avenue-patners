import { db } from "@/db/connection";
import { organizerMembersEventsTable } from "@/db/schema/organizer/organizer_members_events.db";
import { organizerRolesTable } from "@/db/schema/organizer/organizer_roles.db";
import { eq, and, inArray, isNull } from "drizzle-orm";

export namespace OrganizerMemberService {
  export async function assignRolesToUser({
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
    // Validate user exists
    const user = await db.query.userTable.findFirst({ where: (u, { eq }) => eq(u.id, userId) });
    if (!user) throw new Error("User not found");

    // Validate roles exist and belong to organizer
    const roles = await db
      .select()
      .from(organizerRolesTable)
      .where(
        and(
          inArray(organizerRolesTable.id, roleIds),
          eq(organizerRolesTable.organizerId, organizerId),
        ),
      );
    if (roles.length !== roleIds.length)
      throw new Error("One or more roles not found for this organizer");

    // Prevent duplicate assignments
    const existing = await db
      .select()
      .from(organizerMembersEventsTable)
      .where(
        and(
          eq(organizerMembersEventsTable.userId, userId),
          eq(organizerMembersEventsTable.organizerId, organizerId),
          eventId
            ? eq(organizerMembersEventsTable.eventId, eventId)
            : isNull(organizerMembersEventsTable.eventId),
          inArray(organizerMembersEventsTable.roleId, roleIds),
        ),
      );
    const existingRoleIds = new Set(existing.map((m) => m.roleId));
    const toAssign = roleIds.filter((id) => !existingRoleIds.has(id));

    if (toAssign.length === 0) return [];

    const inserted = await db
      .insert(organizerMembersEventsTable)
      .values(
        toAssign.map((roleId) => ({
          userId,
          organizerId,
          eventId: eventId || null,
          roleId,
        })),
      )
      .returning();

    return inserted;
  }

  export async function getUserIdsByOrganizerId(organizerId: string): Promise<string[]> {
    const members = await db
      .select({ userId: organizerMembersEventsTable.userId })
      .from(organizerMembersEventsTable)
      .where(eq(organizerMembersEventsTable.organizerId, organizerId));

    return members.map((m) => m.userId);
  }
}
