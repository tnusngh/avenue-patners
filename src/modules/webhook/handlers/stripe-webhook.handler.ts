import factory from "@/lib/factory";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import StripeService from "@/lib/stripe";
import type { Stripe } from "stripe";
import { handleOrganizerVerification } from "@/modules/organizer/handlers/post-organizer-verify-onboarding.handler";
import type { WebhookContext } from "../types";
import { webhookEventTicketIntentSuccessHandler } from "../../ticket/handlers/webhook-event-ticket-intent-succeded.handler";
import { webhookPayoutPaidHandler } from "@/modules/payments/handlers/webhook-payout-paid.handler";

export const stripeWebhookHandler = factory.createHandlers(async (c: WebhookContext) => {
  try {
    const rawBody = await c.req.text();
    const stripeSignature = c.req.header("stripe-signature");
    if (!stripeSignature) {
      throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
        res: c.json({ message: "Missing Stripe signature" }),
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
        res: c.json({ message: "Invalid webhook signature" }),
      });
    }

    // Set the event in context for handlers to use
    c.set("stripeEvent", event);

    // Route to appropriate handler based on event type
    switch (event.type) {
      case "capability.updated": {
        return handleOrganizerVerification(c);
      }

      case "payment_intent.succeeded": {
        return webhookEventTicketIntentSuccessHandler(c);
      }

      case "payout.paid": {
        return webhookPayoutPaidHandler(c);
      }

      // Add more event types here as needed
      default: {
        // FOR ALL OTHER CASES JUST LOG
        logger.info("Event ignored", {
          module: "webhook",
          action: "handler:stripeWebhookHandler",
          event: event.data.object,
        });
        return c.json(
          { message: "Event ignored", payload: event.data.object },
          StatusCodes.HTTP_200_OK,
        );
      }
    }
  } catch (err: any) {
    if (err instanceof HTTPException) {
      throw err;
    }
    logger.error("Error processing webhook:", {
      module: "webhook",
      action: "handler:stripeWebhookHandler",
      error: err,
    });
    throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
      res: c.json({ message: "Internal server error" }),
    });
  }
});
