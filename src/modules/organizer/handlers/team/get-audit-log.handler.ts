import { z } from "zod";
import { db } from "@/db/connection";
import { organizerMembersTable } from "@/db/schema/organizer/organizer_members.db";
import { organizerMembersEventsTable } from "@/db/schema/organizer/organizer_members_events.db";
import { organizerRolesTable } from "@/db/schema/organizer/organizer_roles.db";
import { userTable } from "@/db/schema/user/users.db";
import { eq, and, isNull, desc } from "drizzle-orm";
import logger from "@/lib/logger";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";
import factory from "@/lib/factory";
import { getUserMiddleware } from "@/middlewares";
import { customZValidator } from "@/middlewares";

const getAuditLogSchema = z.object({
  organizerId: z.string().uuid(),
  eventId: z.string().uuid().optional(),
  limit: z.coerce.number().min(1).max(1000).default(50),
  offset: z.coerce.number().min(0).default(0),
});

export const getAuditLogHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  customZValidator("query", getAuditLogSchema),
  async (c) => {
    try {
      const { organizerId, eventId, limit, offset } = c.req.valid("query");

      let auditLog: any[] = [];
      let totalCount = 0;

      if (eventId) {
        // Get event-specific assignments
        const eventAssignments = await db
          .select({
            assignment: organizerMembersEventsTable,
            role: organizerRolesTable,
            user: {
              id: userTable.id,
              firstName: userTable.firstName,
              lastName: userTable.lastName,
              email: userTable.email,
              phoneNumber: userTable.phoneNumber,
            },
          })
          .from(organizerMembersEventsTable)
          .innerJoin(
            organizerRolesTable,
            eq(organizerMembersEventsTable.roleId, organizerRolesTable.id),
          )
          .innerJoin(userTable, eq(organizerMembersEventsTable.userId, userTable.id))
          .where(
            and(
              eq(organizerMembersEventsTable.organizerId, organizerId),
              eq(organizerMembersEventsTable.eventId, eventId),
            ),
          )
          .orderBy(desc(organizerMembersEventsTable.createdAt))
          .limit(limit)
          .offset(offset);

        // Get total count for pagination
        const totalCountResult = await db
          .select({ count: organizerMembersEventsTable.id })
          .from(organizerMembersEventsTable)
          .where(
            and(
              eq(organizerMembersEventsTable.organizerId, organizerId),
              eq(organizerMembersEventsTable.eventId, eventId),
            ),
          );

        totalCount = totalCountResult.length;
        auditLog = eventAssignments;
      } else {
        // Get organizer-level assignments
        const organizerAssignments = await db
          .select({
            assignment: organizerMembersTable,
            role: organizerRolesTable,
            user: {
              id: userTable.id,
              firstName: userTable.firstName,
              lastName: userTable.lastName,
              email: userTable.email,
              phoneNumber: userTable.phoneNumber,
            },
          })
          .from(organizerMembersTable)
          .innerJoin(organizerRolesTable, eq(organizerMembersTable.roleId, organizerRolesTable.id))
          .innerJoin(userTable, eq(organizerMembersTable.userId, userTable.id))
          .where(
            and(
              eq(organizerMembersTable.organizerId, organizerId),
              eq(organizerMembersTable.isActive, true),
              eq(organizerMembersTable.isTeamMember, true),
            ),
          )
          .orderBy(desc(organizerMembersTable.createdAt))
          .limit(limit)
          .offset(offset);

        // Get total count for pagination
        const totalCountResult = await db
          .select({ count: organizerMembersTable.id })
          .from(organizerMembersTable)
          .where(
            and(
              eq(organizerMembersTable.organizerId, organizerId),
              eq(organizerMembersTable.isActive, true),
              eq(organizerMembersTable.isTeamMember, true),
            ),
          );

        totalCount = totalCountResult.length;
        auditLog = organizerAssignments;
      }

      const auditEntries = auditLog.map((entry) => ({
        id: entry.assignment.id,
        action: "ROLE_ASSIGNED",
        userId: entry.user.id,
        userName:
          `${entry.user.firstName || ""} ${entry.user.lastName || ""}`.trim() || "Unknown User",
        userEmail: entry.user.email,
        userPhone: entry.user.phoneNumber,
        roleId: entry.role.id,
        roleName: entry.role.name,
        roleDescription: entry.role.description,
        createdAt: entry.assignment.createdAt,
        updatedAt: entry.assignment.updatedAt,
        scope: {
          organizerId: entry.assignment.organizerId,
          eventId: "eventId" in entry.assignment ? entry.assignment.eventId : null,
        },
      }));

      logger.info("Audit log fetched", {
        module: "organizer",
        organizerId,
        eventId,
        entriesCount: auditEntries.length,
        totalCount,
        action: "handler:getAuditLogHandler",
      });

      return c.json({
        auditEntries,
        pagination: {
          limit,
          offset,
          totalCount,
          hasMore: offset + limit < totalCount,
        },
        scope: {
          organizerId,
          eventId: eventId || null,
        },
      });
    } catch (err: any) {
      if (err instanceof z.ZodError) {
        logger.warn("Validation error in get-audit-log", {
          module: "organizer",
          issues: err.issues,
          action: "handler:getAuditLogHandler",
        });
        return c.json({ error: "Validation error", details: err.issues }, 400);
      }
      logger.error("Failed to fetch audit log", {
        module: "organizer",
        error: err,
        action: "handler:getAuditLogHandler",
      });
      return c.json({ error: "Internal server error" }, 500);
    }
  },
);
