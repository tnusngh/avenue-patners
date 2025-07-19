import { db } from "@/db/connection";
import { organizerRolesTable } from "@/db/schema/organizer/organizer_roles.db";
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
        .from(organizerRolesTable)
        .where(eq(organizerRolesTable.organizerId, organizerId));
      return c.json({ roles });
    } catch (err) {
      logger.error("Failed to fetch organizer roles", {
        module: "organizer",
        error: err,
        action: "handler:getOrganizerRolesHandler",
      });
      return c.json({ error: "Internal server error" }, 500);
    }
  },
);
