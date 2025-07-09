import { z } from "zod";
import { db } from "@/db/connection";
import { organizerMembersTable } from "@/db/schema/organizer/organizer_members.db";
import { organizerRolesTable } from "@/db/schema/organizer/organizer_roles.db";
import { eq, inArray, and, isNull } from "drizzle-orm";
import logger from "@/lib/logger";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";
import factory from "@/lib/factory";
import { getUserMiddleware } from "@/middlewares";

const assignRolesSchema = z.object({
  userId: z.string().uuid(),
  organizerId: z.string().uuid(),
  roleIds: z.array(z.string().uuid()),
  eventId: z.string().uuid().optional(),
});

export const assignRolesHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  async (c) => {
    try {
      const body = await c.req.json();
      const { userId, organizerId, roleIds, eventId } = assignRolesSchema.parse(body);


      // Validate user exists
      const user = await db.query.userTable.findFirst({ where: (u, { eq }) => eq(u.id, userId) });
      if (!user) {
        logger.warn("User not found", { module: "user", userId });
        return c.json({ error: "User not found" }, 404);
      }

      // Validate roles exist and belong to organizer and are active
      const roles = await db
        .select()
        .from(organizerRolesTable)
        .where(
          and(
            inArray(organizerRolesTable.id, roleIds),
            eq(organizerRolesTable.organizerId, organizerId),
            eq(organizerRolesTable.state, "active"),
          ),
        );
      if (roles.length !== roleIds.length) {
        logger.warn("One or more roles not found or not active for this organizer", {
          module: "organizer",
          organizerId,
          roleIds,
        });
        return c.json(
          { error: "One or more roles not found or not active for this organizer" },
          400,
        );
      }

      // Prevent duplicate assignments
      const whereClauses = [
        eq(organizerMembersTable.userId, userId),
        eq(organizerMembersTable.organizerId, organizerId),
        inArray(organizerMembersTable.roleId, roleIds),
      ];
      if (eventId) {
        whereClauses.push(eq(organizerMembersTable.eventId, eventId));
      } else {
        whereClauses.push(isNull(organizerMembersTable.eventId));
      }
      const existing = await db
        .select()
        .from(organizerMembersTable)
        .where(and(...whereClauses));
      const existingRoleIds = new Set(existing.map((m) => m.roleId));
      const toAssign = roleIds.filter((id) => !existingRoleIds.has(id));

      if (toAssign.length === 0) {
        logger.info("All roles already assigned", {
          module: "organizer",
          userId,
          organizerId,
          roleIds,
        });
        return c.json({ message: "All roles already assigned." });
      }

      const inserted = await db
        .insert(organizerMembersTable)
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

      logger.info("Roles assigned", {
        module: "organizer",
        userId,
        organizerId,
        roleIds: toAssign,
      });
      return c.json({ message: "Roles assigned.", assignments: inserted });
    } catch (err: any) {
      if (err instanceof z.ZodError) {
        logger.warn("Validation error in assign-roles", {
          module: "organizer",
          issues: err.issues,
        });
        return c.json({ error: "Validation error", details: err.issues }, 400);
      }
      logger.error("Failed to assign roles", { module: "organizer", error: err });
      return c.json({ error: "Internal server error" }, 500);
    }
  },
);
