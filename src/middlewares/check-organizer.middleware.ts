import type { Context, Next } from "hono";
import logger from "../lib/logger";
import { organizersTable } from "../db/schema/organizers.db";
import { db } from "../db/connection";
import { eq } from "drizzle-orm";
import factory from "@/lib/factory";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "../config/status-codes";

/**
 * Check if the user is an organizer and set the organizerId in the context
 */
export const checkOrganizerMiddleware = factory.createMiddleware(async (c: Context, next: Next) => {
  try {
    const userId = c.var.userId;

    const organizer = await db.query.organizersTable.findFirst({
      where: eq(organizersTable.userId, userId),
    });

    if (!organizer) {
      throw new HTTPException(StatusCodes.HTTP_403_FORBIDDEN, {
        message: "You are not an organizer",
        res: c.json({ message: "You are not an organizer" }, StatusCodes.HTTP_403_FORBIDDEN),
      });
    }

    c.set("organizerId", organizer.id);
    c.set("organizer", organizer);

    await next();
  } catch (error) {
    logger.error("Error checking organizer", error);
    if (error instanceof HTTPException) {
      throw error;
    }
    throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
      message: "Internal Server Error",
      res: c.json({ message: "Internal Server Error" }, StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR),
    });
  }
});
