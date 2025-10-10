import factory from "@/lib/factory";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import StripeService, { StripeAccountType } from "@/lib/stripe";
import type { Stripe } from "stripe";
import { handleOrganizerVerification } from "@/modules/organizer/handlers/post-organizer-verify-onboarding.handler";
import { handlePayrollEmployeeVerification } from "@/modules/organizer/handlers/post-payroll-employee-verify-onboarding.handler";
import type { WebhookContext } from "../types";
import { webhookPayoutHandler } from "@/modules/payments/handlers/webhook-payout.handler";
import { webhookPayoutPaidHandler } from "../../payments/handlers/webhook-payout-paid.handler";

export const stripeWebhookConnectHandler = factory.createHandlers(async (c: WebhookContext) => {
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
      event = await stripeService.verifyWebhookEvent(rawBody, stripeSignature, "connect");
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
        // Get the account ID from the capability object
        const capability = event.data.object;
        const accountId = capability.account as string;

        // Fetch the account to get metadata
        const stripeService = new StripeService();
        let account;
        try {
          account = await stripeService.getAccount(accountId);
        } catch (error) {
          logger.error("Failed to retrieve account for capability update", {
            module: "webhook",
            action: "handler:stripeWebhookConnectHandler",
            accountId,
            error,
          });
          // Fallback to organizer verification if we can't get account details
          return handleOrganizerVerification(c);
        }

        const accountType = account.metadata?.accountType;

        if (accountType === StripeAccountType.PAYROLL_EMPLOYEE) {
          return handlePayrollEmployeeVerification(c);
        } else {
          // Default to organizer verification for all other cases
          return handleOrganizerVerification(c);
        }
      }
      // Add more event types here as needed
      case "payout.paid": {
        return webhookPayoutPaidHandler(c);
      }

      case "payout.paid": {
        return webhookPayoutHandler(c);
      }

      default: {
        logger.info("Event ignored", {
          module: "webhook",
          action: "handler:stripeWebhookConnectHandler",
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
      action: "handler:stripeWebhookConnectHandler",
      error: err,
    });
    throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
      res: c.json({ message: "Internal server error" }),
    });
  }
});
