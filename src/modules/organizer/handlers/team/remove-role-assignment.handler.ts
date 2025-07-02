import { z } from "zod";
import { db } from "@/db/connection";
import { eventMembersTable } from "@/db/schema/event/event_members.db";
import { eq, and, inArray, isNull } from "drizzle-orm";
import logger from "@/lib/logger";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";
import factory from "@/lib/factory";
import { getUserMiddleware } from "@/middlewares";

const removeRoleAssignmentSchema = z.object({
  userId: z.string().uuid(),
  organizerId: z.string().uuid(),
  roleIds: z.array(z.string().uuid()),
  eventId: z.string().uuid().optional(),
});

export const removeRoleAssignmentHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  async (c) => {
    try {
      const body = await c.req.json();
      const { userId, organizerId, roleIds, eventId } = removeRoleAssignmentSchema.parse(body);

      // Build where clause for removing role assignments
      const whereClauses = [
        eq(eventMembersTable.userId, userId),
        eq(eventMembersTable.organizerId, organizerId),
        inArray(eventMembersTable.roleId, roleIds),
        eq(eventMembersTable.isActive, true),
      ];

      if (eventId) {
        whereClauses.push(eq(eventMembersTable.eventId, eventId));
      } else {
        whereClauses.push(isNull(eventMembersTable.eventId));
      }

      // Soft delete the role assignments
      const updatedAssignments = await db
        .update(eventMembersTable)
        .set({ isActive: false, updatedAt: new Date() })
        .where(and(...whereClauses))
        .returning();

      if (updatedAssignments.length === 0) {
        logger.warn("No active role assignments found to remove", {
          module: "organizer",
          userId,
          organizerId,
          roleIds,
          eventId,
        });
        return c.json({ message: "No active role assignments found to remove" }, 404);
      }

      logger.info("Role assignments removed", {
        module: "organizer",
        userId,
        organizerId,
        roleIds,
        eventId,
        removedCount: updatedAssignments.length,
      });

      return c.json({
        message: "Role assignments removed successfully",
        removedCount: updatedAssignments.length,
      });
    } catch (err: any) {
      if (err instanceof z.ZodError) {
        logger.warn("Validation error in remove-role-assignment", {
          module: "organizer",
          issues: err.issues,
        });
        return c.json({ error: "Validation error", details: err.issues }, 400);
      }
      logger.error("Failed to remove role assignments", { module: "organizer", error: err });
      return c.json({ error: "Internal server error" }, 500);
    }
  },
);
