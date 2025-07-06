import { db } from "@/db/connection";
import { organizerMembersTable } from "@/db/schema/organizer/organizer_members.db";
import { organizerRolesTable } from "@/db/schema/event/event_roles.db";
import { userTable } from "@/db/schema/user/users.db";
import { eq, and, isNull } from "drizzle-orm";
import logger from "@/lib/logger";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";
import factory from "@/lib/factory";
import { getUserMiddleware } from "@/middlewares";

export const getTeamMembersHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  async (c) => {
    try {
      const organizerId = c.req.query("organizerId") || c.req.param("organizerId");
      const eventId = c.req.query("eventId") || c.req.param("eventId");
      if (!organizerId) {
        return c.json({ error: "Missing organizerId" }, 400);
      }
      // Build where clause
      const whereClauses = [
        eq(organizerMembersTable.organizerId, organizerId),
        eq(organizerMembersTable.isActive, true),
      ];
      if (eventId) {
        whereClauses.push(eq(organizerMembersTable.eventId, eventId));
      } else {
        whereClauses.push(isNull(organizerMembersTable.eventId));
      }
      // Join organizerMembersTable, organizerRolesTable, userTable
      const rows = await db
        .select({
          user: userTable,
          role: organizerRolesTable,
          eventMember: organizerMembersTable,
        })
        .from(organizerMembersTable)
        .innerJoin(
          organizerRolesTable,
          and(
            eq(organizerMembersTable.roleId, organizerRolesTable.id),
            eq(organizerRolesTable.state, "active"),
          ),
        )
        .innerJoin(userTable, eq(organizerMembersTable.userId, userTable.id))
        .where(and(...whereClauses));
      // Group by user, aggregate roles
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
        membersMap.get(userId).roles.push(row.role);
        membersMap.get(userId).assignments.push(row.eventMember);
      }
      const members = Array.from(membersMap.values());
      return c.json({ members });
    } catch (err) {
      logger.error("Failed to fetch team members", { module: "organizer", error: err });
      return c.json({ error: "Internal server error" }, 500);
    }
  },
);
