import type { Context, Next } from "hono";
import logger from "../lib/logger";
import { organizersTable } from "../db/schema/organizer/organizers.db";
import { db } from "../db/connection";
import { eq } from "drizzle-orm";
import StripeService from "@/lib/stripe";
import factory from "@/lib/factory";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "../config/status-codes";

/**
 * NOTE: This middleware is not in use currently. When the need arises, it can be used to check if the organizer is onboarded onto Stripe.
 * You'll need to change the implementation because when this middleware was created, there was only one organizer account per user but
 * now there can be multiple organizer accounts per user.
 */
export const isOrganizerOnboardedMiddleware = factory.createMiddleware(
  async (c: Context, next: Next) => {
    try {
      const organizer = c.var.organizer;

      if (!organizer) {
        throw new HTTPException(StatusCodes.HTTP_403_FORBIDDEN, {
          res: c.json({ message: "Organizer not found" }),
        });
      }

      // STEP 1: Check if the organizer has a phone number or email
      if (!organizer.organizerPhone || !organizer.organizerEmail) {
        throw new HTTPException(StatusCodes.HTTP_403_FORBIDDEN, {
          res: c.json({ message: "Organizer phone or email is not set" }),
        });
      }

      // STEP 2: Check if the organizer is onboarded onto Stripe, if yes, set isStripeOnboarded to true else return error
      if (!organizer.isStripeOnboarded) {
        const stripeService = new StripeService();
        const isOnboarded = await stripeService.isOrganizerOnboarded(organizer.stripeAccountId);

        if (!isOnboarded) {
          throw new HTTPException(StatusCodes.HTTP_403_FORBIDDEN, {
            res: c.json({ message: "Organizer is not onboarded onto Stripe" }),
          });
        } else {
          await db
            .update(organizersTable)
            .set({ isStripeOnboarded: true })
            .where(eq(organizersTable.id, organizer.id));
        }
      }
      await next();
    } catch (error) {
      logger.error("Error checking organizer", {
        module: "organizer",
        action: "isOrganizerOnboardedMiddleware",
        error: error instanceof Error ? error.message : "Unknown error",
      });
      if (error instanceof HTTPException) {
        throw error;
      }

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal Server Error" }),
      });
    }
  },
);
