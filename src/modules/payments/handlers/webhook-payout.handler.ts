import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import { type WebhookContext } from "@/modules/webhook/types";
import StatusCodes from "@/config/status-codes";
import type Stripe from "stripe";
import StripeService from "@/lib/stripe";
import { PayoutsService } from "@/db/services/payouts.service";
import { OrganizerService } from "@/db/services/organizer.service";
import { PayoutStatus } from "@/db/schema";
import { PayoutType } from "@/db/schema/payments/payouts.db";

export async function webhookPayoutHandler(c: WebhookContext) {
  try {
    const event = c.get("stripeEvent");
    const eventObj = event.data.object as unknown as Stripe.Payout;

    // if payout already exists then ignore the event
    const existingPayout = await PayoutsService.getByStripePayoutId(eventObj.id);

    if (existingPayout) {
      logger.info("Duplicate webhook event received, ignoring it.", {
        module: "payments",
        action: "webhook:payouts:webhookPayoutPaidHandler",
        stripePayoutId: eventObj.id,
      });

      return c.json(
        { message: "Payout with same id already exists", payload: event.data.object },
        StatusCodes.HTTP_200_OK,
      );
    }

    if (!eventObj.destination || !event.account) {
      throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
        res: c.json({
          message: "Invalid event object",
        }),
      });
    }

    // get organizer id from db
    const organizer = await OrganizerService.getByStripeAccountId(event.account);

    if (!organizer) {
      throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
        res: c.json({
          message: "Organizer not found",
        }),
      });
    }

    const stripe = new StripeService();
    const bankDetails = await stripe.getConnectAccountBankDetails(
      eventObj.destination as string,
      event.account,
    );

    if (!bankDetails) {
      throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
        res: c.json({
          message: "Invalid bank details",
        }),
      });
    }

    // save payout in db
    await PayoutsService.create({
      organizerId: organizer.id,
      stripePayoutId: eventObj.id,
      payout_type: eventObj.method === "instant" ? PayoutType.INSTANT : PayoutType.STANDARD,
      amount: eventObj.amount,
      currency: eventObj.currency,
      bankAccountLastFour: bankDetails.last4,
      stripeBankAccountId: eventObj.destination as string,
      createdAt: new Date(eventObj.created),
      arrivedAt: new Date(eventObj.arrival_date),
      status: PayoutStatus.SUCCEEDED,
    });

    // Update payout in organizer stats using atomic increment
    await OrganizerService.incrementStat(organizer.id, "totalPayoutPaidAmount", eventObj.amount);

    return c.json({
      message: "Payout saved in db successfully",
    });
  } catch (err) {
    if (err instanceof HTTPException) {
      throw err;
    }

    logger.error("Error in payout success handler", {
      module: "payments",
      action: "handler:handlePayoutSuccess",
      error: err,
    });

    throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
      res: c.json({
        message: "Internal server error",
      }),
    });
  }
}
