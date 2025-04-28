import type { Context, Next } from "hono";
import logger from "../lib/logger";
import { organizersTable } from "../db/schema/organizers.db";
import { db } from "../db/connection";
import { eq } from "drizzle-orm";
import StripeService from "@/lib/stripe";

export async function isOrganizerOnboardedMiddleware(c: Context, next: Next) {
  try {
    const organizer = c.var.organizer;

    // STEP 1: Check if the organizer has a phone number or email
    if (!organizer.organizerPhone || !organizer.organizerEmail) {
      return c.json({ message: "Organizer phone or email is not set" }, 403);
    }

    // STEP 2: Check if the organizer is onboarded onto Stripe, if yes, set isStripeOnboarded to true else return error
    if (!organizer.isStripeOnboarded) {
      const stripeService = new StripeService();
      const isOnboarded = await stripeService.isOrganizerOnboarded(organizer.stripeAccountId);

      if (!isOnboarded) {
        return c.json({ message: "Organizer is not onboarded onto Stripe" }, 403);
      } else {
        await db
          .update(organizersTable)
          .set({ isStripeOnboarded: true })
          .where(eq(organizersTable.id, organizer.id));
      }
    }
    await next();
  } catch (err) {
    logger.error("Error checking organizer", err);
    return c.json({ message: "Internal Server Error" }, 500);
  }
}
