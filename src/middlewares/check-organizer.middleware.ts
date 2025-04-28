import type { Context, Next } from "hono";
import logger from "../lib/logger";
import { organizersTable } from "../db/schema/organizers.db";
import { db } from "../db/connection";
import { eq } from "drizzle-orm";

/**
 * Check if the user is an organizer and set the organizerId in the context
 * @param c - The context object
 * @param next - The next middleware function
 * @returns The next middleware function
 */
export async function checkOrganizerMiddleware(c: Context, next: Next) {
  try {
    const userId = c.var.userId;

    const organizer = await db.query.organizersTable.findFirst({
      where: eq(organizersTable.userId, userId),
    });

    if (!organizer) {
      return c.json({ message: "You are not an organizer" }, 403);
    }

    c.set("organizerId", organizer.id);
    c.set("organizer", organizer);

    await next();
  } catch (err) {
    logger.error("Error checking organizer", err);
    return c.json({ message: "Internal Server Error" }, 500);
  }
}
