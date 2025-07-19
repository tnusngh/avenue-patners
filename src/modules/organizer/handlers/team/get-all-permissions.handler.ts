import { db } from "@/db/connection";
import { permissionsTable } from "@/db/schema/common/permissions.db";
import logger from "@/lib/logger";
import { enforceAuthMiddleware } from "@/middlewares/enforce-auth-middleware";
import factory from "@/lib/factory";
import { getUserMiddleware } from "@/middlewares";

export const getAllPermissionsHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  async (c) => {
    try {
      const permissions = await db.select().from(permissionsTable);
      return c.json({ permissions });
    } catch (err) {
      logger.error("Failed to fetch permissions", {
        module: "organizer",
        error: err,
        action: "handler:getAllPermissionsHandler",
      });
      return c.json({ error: "Internal server error" }, 500);
    }
  },
);
