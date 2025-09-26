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

    // if payout already exists then ignore the event
    const existingPayout = await PayoutsService.getByStripePayoutId(eventObj.id);

    if (event.type === "payout.created") {
      if (existingPayout) {
        return c.json({ message: "Payout already exists (created)" }, StatusCodes.HTTP_200_OK);
      }

      // create payout as PENDING
      await PayoutsService.create({
        organizerId: organizer.id,
        stripePayoutId: eventObj.id,
        payout_type: eventObj.method === "instant" ? PayoutType.INSTANT : PayoutType.STANDARD,
        amount: eventObj.amount,
        currency: eventObj.currency,
        bankAccountLastFour: bankDetails.last4,
        stripeBankAccountId: eventObj.destination as string,
        createdAt: new Date(eventObj.created * 1000),
        arrivedAt: new Date(eventObj.arrival_date * 1000),
        status: PayoutStatus.PENDING,
      });

      return c.json({ message: "Payout created in db (pending)" });
    }

    if (event.type === "payout.paid") {
      if (!existingPayout) {
        // create directly as SUCCEEDED if we somehow missed `created`
        await PayoutsService.create({
          organizerId: organizer.id,
          stripePayoutId: eventObj.id,
          payout_type: eventObj.method === "instant" ? PayoutType.INSTANT : PayoutType.STANDARD,
          amount: eventObj.amount,
          currency: eventObj.currency,
          bankAccountLastFour: bankDetails.last4,
          stripeBankAccountId: eventObj.destination as string,
          createdAt: new Date(eventObj.created * 1000),
          arrivedAt: new Date(eventObj.arrival_date * 1000),
          status: PayoutStatus.SUCCEEDED,
        });
      } else {
        // update existing to SUCCEEDED
        await PayoutsService.updateStatus(eventObj.id, PayoutStatus.SUCCEEDED);
      }

      // increment stats on payout paid
      await OrganizerService.incrementStat(organizer.id, "totalPayoutPaidAmount", eventObj.amount);

      return c.json({ message: "Payout marked as paid in db" });
    }

    return c.json({ message: "Event ignored" }, StatusCodes.HTTP_200_OK);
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
