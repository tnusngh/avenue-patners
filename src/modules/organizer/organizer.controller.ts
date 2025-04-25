import type { Context } from "hono";
import StripeService from "@/lib/stripe";
import logger from "@/lib/logger";
import { createOrganizer } from "@/db/services/organizer.service";
import { type PostOnboardingSchema } from "./organizer.schema";

/**
 * Onboard a new organizer
 * @description
 * This controller is used to onboard a new organizer:
 * 1. Get the organizer name from the request body
 * 2. Get the user id from the session
 * 3. Create a new connected account in Stripe
 * 4. Create a new organizer in the database
 * 5. Create an account link for the connected account
 * 6. Return the created organizer
 *
 * @param c - The context object
 * @returns The created organizer
 */
export async function postOnboardingHandler(c: Context) {
  try {
    const { organizerName } = await c.req.json<PostOnboardingSchema>();

    const userId = c.get("userId");

    if (!userId) {
      return c.json({ message: "You must be logged in to access this resource" }, 401);
    }

    const stripeService = new StripeService();

    const account = await stripeService.createConnectedAccount();
    const organizer = await createOrganizer(organizerName, account.id, userId);
    const accountLink = await stripeService.createAccountLink(account.id);

    return c.json(
      {
        message: "organizer created successfully",
        payload: {
          accountLink: accountLink.url,
          organizerId: organizer[0].id,
        },
      },
      200,
    );
  } catch (err) {
    logger.error("Error creating connected account: ", err);
    return c.json({ message: "Internal server error" }, 500);
  }
}
