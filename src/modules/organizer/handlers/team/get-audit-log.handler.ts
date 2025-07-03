import { z } from "zod";
import { db } from "@/db/connection";
import { eventMembersTable } from "@/db/schema/event/event_members.db";
import { organizerRolesTable } from "@/db/schema/event/event_roles.db";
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

      // Build where clause
      const whereClauses = [eq(eventMembersTable.organizerId, organizerId)];

      if (eventId) {
        whereClauses.push(eq(eventMembersTable.eventId, eventId));
      } else {
        whereClauses.push(isNull(eventMembersTable.eventId));
      }

      // Fetch audit log (role assignments/changes)
      const auditLog = await db
        .select({
          assignment: eventMembersTable,
          role: organizerRolesTable,
          user: {
            id: userTable.id,
            firstName: userTable.firstName,
            lastName: userTable.lastName,
            email: userTable.email,
            phoneNumber: userTable.phoneNumber,
          },
        })
        .from(eventMembersTable)
        .innerJoin(organizerRolesTable, eq(eventMembersTable.roleId, organizerRolesTable.id))
        .innerJoin(userTable, eq(eventMembersTable.userId, userTable.id))
        .where(and(...whereClauses))
        .orderBy(desc(eventMembersTable.createdAt))
        .limit(limit)
        .offset(offset);

      // Get total count for pagination
      const totalCountResult = await db
        .select({ count: eventMembersTable.id })
        .from(eventMembersTable)
        .where(and(...whereClauses));

      const totalCount = totalCountResult.length;

      const auditEntries = auditLog.map((entry) => ({
        id: entry.assignment.id,
        action: entry.assignment.isActive ? "ROLE_ASSIGNED" : "ROLE_REMOVED",
        userId: entry.user.id,
        userName:
          `${entry.user.firstName || ""} ${entry.user.lastName || ""}`.trim() || "Unknown User",
        userEmail: entry.user.email,
        userPhone: entry.user.phoneNumber,
        roleId: entry.role.id,
        roleName: entry.role.name,
        roleDescription: entry.role.description,
        isActive: entry.assignment.isActive,
        createdAt: entry.assignment.createdAt,
        updatedAt: entry.assignment.updatedAt,
        scope: {
          organizerId: entry.assignment.organizerId,
          eventId: entry.assignment.eventId,
        },
      }));

      logger.info("Audit log fetched", {
        module: "organizer",
        organizerId,
        eventId,
        entriesCount: auditEntries.length,
        totalCount,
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
        });
        return c.json({ error: "Validation error", details: err.issues }, 400);
      }
      logger.error("Failed to fetch audit log", { module: "organizer", error: err });
      return c.json({ error: "Internal server error" }, 500);
    }
  },
);
