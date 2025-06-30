import { db } from "@/db/connection";
import { eventRolesTable } from "@/db/schema/event/event_roles.db";
import { eq } from "drizzle-orm";
import logger from "@/lib/logger";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";
import factory from "@/lib/factory";
import { getUserMiddleware } from "@/middlewares";

export const getOrganizerRolesHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  async (c) => {
    try {
      const organizerId = c.req.query("organizerId") || c.req.param("organizerId");
      if (!organizerId) {
        return c.json({ error: "Missing organizerId" }, 400);
      }
      const roles = await db
        .select()
        .from(eventRolesTable)
        .where(eq(eventRolesTable.organizerId, organizerId));
      return c.json({ roles });
    } catch (err) {
      logger.error("Failed to fetch organizer roles", {
        module: "get-organizer-roles",
        error: err,
      });
      return c.json({ error: "Internal server error" }, 500);
    }
  },
);
