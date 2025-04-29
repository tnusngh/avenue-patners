import type { Context } from "hono";
import StripeService from "@/lib/stripe";
import logger from "@/lib/logger";
import { createOrganizerService, doesOrganizerExistService } from "@/db/services/organizer.service";
import { type PostOnboardingSchema } from "./organizer.schema";

/**
 * Onboard a new organizer
 * @description
 * This controller is used to onboard a new organizer:
 * 1. Get the organizer name from the request body
 * 2. Get the user id from the session
 * 3. Check if an organizer with the same name or email already exists
 * 4. Create a new connected account in Stripe
 * 5. Create a new organizer in the database
 * 6. Create an account link for the connected account
 * 7. Return the created organizer
 *
 * @param c - The context object
 * @returns The created organizer
 */
export async function postOnboardingHandler(c: Context) {
  try {
    const { organizerName, organizerEmail } = await c.req.json<PostOnboardingSchema>();

    const userId = c.get("userId");
    if (!userId) {
      return c.json({ message: "You must be logged in to access this resource" }, 401);
    }

    // Check if organizer exists with same name or email
    const existingOrganizer = await doesOrganizerExistService(organizerName, organizerEmail);
    if (existingOrganizer) {
      return c.json({ message: "Organizer already exists with same name or email" }, 409);
    }

    const stripeService = new StripeService();

    const account = await stripeService.createConnectedAccount();
    await createOrganizerService(organizerName, organizerEmail, account.id, userId);
    const accountLink = await stripeService.createAccountLink(account.id);

    return c.json(
      {
        message: "organizer created successfully",
        payload: {
          accountLink: accountLink.url,
        },
      },
      200,
    );
  } catch (err) {
    logger.error("Error creating connected account: ", err);
    return c.json({ message: "Internal server error" }, 500);
  }
}

export async function postVerifyOnboardingHandler(c: Context) {
  try {
    return c.json(
      { message: "Organizer verified successfully", payload: { data: c.req.json() } },
      200,
    );
  } catch (err) {
    logger.error("Error verifying connected account: ", err);
    return c.json({ message: "Internal server error" }, 500);
  }
}
