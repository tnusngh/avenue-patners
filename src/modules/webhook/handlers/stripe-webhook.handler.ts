import factory from "@/lib/factory";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import StripeService, { StripeAccountType } from "@/lib/stripe";
import type { Stripe } from "stripe";
import { handleOrganizerVerification } from "@/modules/organizer/handlers/post-organizer-verify-onboarding.handler";
import type { WebhookContext } from "../types";
import { webhookEventTicketIntentSuccessHandler } from "../../ticket/handlers/webhook-event-ticket-intent-succeded.handler";
import { handlePayrollEmployeeVerification } from "../../organizer/handlers/post-payroll-employee-verify-onboarding.handler";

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

      case "payment_intent.succeeded": {
        // Check if this is a platform topup payment and skip ticket processing
        const eventObj = event.data.object;
        const metaData = eventObj.metadata;

        if (metaData?.type === "platform_balance_topup") {
          logger.info("Skipping platform topup payment in main webhook handler", {
            module: "webhook",
            action: "handler:stripeWebhookHandler:skipPlatformTopup",
            stripeIntentId: eventObj.id,
            organizerId: metaData.organizerId,
          });

          return c.json(
            { message: "Platform topup payment - skipped ticket processing" },
            StatusCodes.HTTP_200_OK,
          );
        }

        return webhookEventTicketIntentSuccessHandler(c);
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
