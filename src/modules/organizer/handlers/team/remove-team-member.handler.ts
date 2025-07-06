import { z } from "zod";
import { db } from "@/db/connection";
import { organizerMembersTable } from "@/db/schema/organizer/organizer_members.db";
import { eq, and, isNull } from "drizzle-orm";
import logger from "@/lib/logger";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";
import factory from "@/lib/factory";
import { getUserMiddleware } from "@/middlewares";
import { customZValidator } from "@/middlewares";

const removeTeamMemberSchema = z.object({
  organizerId: z.string().uuid(),
  eventId: z.string().uuid().optional(),
});

export const removeTeamMemberHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  customZValidator("param", z.object({ userId: z.string().uuid() })),
  customZValidator("query", removeTeamMemberSchema),
  async (c) => {
    try {
      const { userId } = c.req.valid("param");
      const { organizerId, eventId } = c.req.valid("query");

      // Build where clause to remove all role assignments for the user
      const whereClauses = [
        eq(organizerMembersTable.userId, userId),
        eq(organizerMembersTable.organizerId, organizerId),
        eq(organizerMembersTable.isActive, true),
      ];

      if (eventId) {
        whereClauses.push(eq(organizerMembersTable.eventId, eventId));
      } else {
        whereClauses.push(isNull(organizerMembersTable.eventId));
      }

      // Soft delete all role assignments for the user in the specified scope
      const removedAssignments = await db
        .update(organizerMembersTable)
        .set({ isActive: false, updatedAt: new Date() })
        .where(and(...whereClauses))
        .returning();

      if (removedAssignments.length === 0) {
        logger.warn("No active team member assignments found to remove", {
          module: "organizer",
          userId,
          organizerId,
          eventId,
        });
        return c.json({ message: "No active team member assignments found" }, 404);
      }

      logger.info("Team member removed", {
        module: "organizer",
        userId,
        organizerId,
        eventId,
        removedAssignmentsCount: removedAssignments.length,
      });

      return c.json({
        message: "Team member removed successfully",
        removedAssignmentsCount: removedAssignments.length,
        scope: {
          organizerId,
          eventId: eventId || null,
        },
      });
    } catch (err: any) {
      if (err instanceof z.ZodError) {
        logger.warn("Validation error in remove-team-member", {
          module: "organizer",
          issues: err.issues,
        });
        return c.json({ error: "Validation error", details: err.issues }, 400);
      }
      logger.error("Failed to remove team member", { module: "organizer", error: err });
      return c.json({ error: "Internal server error" }, 500);
    }
  },
);
