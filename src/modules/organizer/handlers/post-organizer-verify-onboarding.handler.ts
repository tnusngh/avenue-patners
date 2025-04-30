import factory from "@/lib/factory";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import StripeService from "@/lib/stripe";
import type { Stripe } from "stripe";
import { OrganizerService } from "@/db/services/organizer.service";

export const postVerifyOrganizerOnboardingHandler = factory.createHandlers(async (c) => {
  try {
    const rawBody = await c.req.text();
    const stripeSignature = c.req.header("stripe-signature");
    if (!stripeSignature) {
      throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
        message: "Missing Stripe signature",
      });
    }

    // VERIFY WEBHOOK
    const stripeService = new StripeService();
    let event: Stripe.Event;
    try {
      event = await stripeService.verifyWebhookEvent(rawBody, stripeSignature);
    } catch (err: any) {
      logger.error("⚠️ Stripe webhook constructEvent failed:", err.message);
      throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
        message: "Invalid webhook signature",
      });
    }

    if (event.type === "capability.updated") {
      const capability = event.data.object as Stripe.Capability;
      const prev = (event.data.previous_attributes || {}) as Partial<Stripe.Capability>;

      if (prev.status !== "active" && capability.status === "active") {
        logger.info(
          `✅ Stripe capability "${capability.id}" is now active for account ${capability.account}.`,
        );
        // MARK ORGANIZER AS ONBOARDED
        OrganizerService.markAsOnboarded(capability.account as string);
        return c.json({ message: "Organizer verified successfully" }, StatusCodes.HTTP_200_OK);
      }
    }

    // FOR ALL OTHER CASES JUST LOG
    logger.info("Event ignored", event.data.object);
    return c.json(
      { message: "Event ignored", payload: event.data.object },
      StatusCodes.HTTP_200_OK,
    );
  } catch (err: any) {
    if (err instanceof HTTPException) {
      throw err;
    }
    logger.error("Error verifying connected account:", err);
    throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
      message: "Internal server error",
    });
  }
});
