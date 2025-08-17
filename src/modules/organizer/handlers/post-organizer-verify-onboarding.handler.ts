import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import type { Stripe } from "stripe";
import { OrganizerService } from "@/db/services/organizer.service";
import type { WebhookContext } from "@/modules/webhook/types";
import StripeService from "@/lib/stripe";

export async function handleOrganizerVerification(c: WebhookContext) {
  try {
    const event = c.get("stripeEvent");
    const capability = event.data.object as Stripe.Capability;
    const prev = (event.data.previous_attributes as Partial<Stripe.Capability>) || {};

    logger.info("Capability: ", {
      module: "organizer",
      action: "handler:handleOrganizerVerification",
      capability,
    });
    logger.info("Previous: ", {
      module: "organizer",
      action: "handler:handleOrganizerVerification",
      prev,
    });

    if (prev.status !== "active" && capability.status === "active") {
      logger.info(
        `Stripe capability "${capability.id}" is now active for account ${capability.account as string}.`,
        {
          module: "organizer",
          action: "handler:handleOrganizerVerification",
          capabilityId: capability.id,
          accountId: capability.account as string,
        },
      );
      // MARK ORGANIZER AS ONBOARDED
      await OrganizerService.markAsOnboarded(capability.account as string);

      const organizer = await OrganizerService.getByStripeAccountId(capability.account as string);

      logger.info("Organizer", {
        module: "organizer",
        action: "handler:handleOrganizerVerification",
        organizer,
      });

      if (organizer) {
        const stripeService = new StripeService();
        await stripeService.updateConnectedAccount(capability.account as string, {
          organizerId: organizer.id,
        });
      }
      return c.json({ message: "Organizer verified successfully" }, StatusCodes.HTTP_200_OK);
    }

    return c.json(
      { message: "Event ignored", payload: event.data.object },
      StatusCodes.HTTP_200_OK,
    );
  } catch (err: any) {
    if (err instanceof HTTPException) {
      throw err;
    }
    logger.error("Error verifying connected account:", {
      module: "organizer",
      action: "handler:handleOrganizerVerification",
      error: err,
    });
    throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
      res: c.json({ message: "Internal server error" }),
    });
  }
}
