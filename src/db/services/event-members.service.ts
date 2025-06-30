import { db } from "@/db/connection";
import { eventMembersTable } from "@/db/schema/event/event_members.db";
import { eventRolesTable } from "@/db/schema/event/event_roles.db";
import { userTable } from "@/db/schema/user/users.db";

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
    .from(eventRolesTable)
    .where((r, { inArray, eq }) => inArray(r.id, roleIds).and(eq(r.organizerId, organizerId)));
  if (roles.length !== roleIds.length)
    throw new Error("One or more roles not found for this organizer");

  // Prevent duplicate assignments
  const existing = await db
    .select()
    .from(eventMembersTable)
    .where((m, { eq, inArray, and }) =>
      eq(m.userId, userId)
        .and(eq(m.organizerId, organizerId))
        .and(eventId ? eq(m.eventId, eventId) : eq(m.eventId, null))
        .and(inArray(m.roleId, roleIds)),
    );
  const existingRoleIds = new Set(existing.map((m) => m.roleId));
  const toAssign = roleIds.filter((id) => !existingRoleIds.has(id));

  if (toAssign.length === 0) return [];

  const inserted = await db
    .insert(eventMembersTable)
    .values(
      toAssign.map((roleId) => ({
        userId,
        organizerId,
        eventId: eventId || null,
        roleId,
        isActive: true,
      })),
    )
    .returning();

  return inserted;
}
