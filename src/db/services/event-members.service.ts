import { db } from "@/db/connection";
import { eventMembersTable } from "@/db/schema/event/event_members.db";
import { organizerRolesTable } from "@/db/schema/event/event_roles.db";
import { eq, and, inArray, isNull } from "drizzle-orm";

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
    .where(and(inArray(organizerRolesTable.id, roleIds), eq(organizerRolesTable.organizerId, organizerId)));
  if (roles.length !== roleIds.length)
    throw new Error("One or more roles not found for this organizer");

  // Prevent duplicate assignments
  const existing = await db
    .select()
    .from(eventMembersTable)
    .where(
      and(
        eq(eventMembersTable.userId, userId),
        eq(eventMembersTable.organizerId, organizerId),
        eventId ? eq(eventMembersTable.eventId, eventId) : isNull(eventMembersTable.eventId),
        inArray(eventMembersTable.roleId, roleIds)
      )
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
