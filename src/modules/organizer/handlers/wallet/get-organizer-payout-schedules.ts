import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import { OrganizerService } from "@/db/services/organizer.service";
import StatusCodes from "@/config/status-codes";
import Stripe from "@/lib/stripe";

export const getOrganizerPayoutSchedules = factory.createHandlers(
  PermissionGuards.payments.payouts.read(),
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
    }),
  ),
  async (c) => {
    const { organizerId } = c.req.valid("param");
    try {
      const organizer = await OrganizerService.getById(organizerId);

      if (!organizer) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "Organizer not found" }),
        });
      }

      const stripe = new Stripe();

      // Get all payouts (past, current, and upcoming)
      const payouts = await stripe.getConnectAccountPayouts(organizer.stripeAccountId, {
        limit: 100,
      });

      // Get bank accounts for account information
      const bankAccounts = await stripe.getConnectAccountBankAccounts(organizer.stripeAccountId);

      // Format payout schedules
      const payoutSchedules = payouts.map((payout) => {
        // Find the bank account used for this payout
        const bankAccount = bankAccounts.find(
          (account) => account.object === "bank_account" && account.id === payout.destination,
        );

        return {
          amount: payout.amount,
          account: bankAccount
            ? {
                bankName: (bankAccount as any).bank_name,
                last4: bankAccount.last4,
              }
            : null,
          initiatedDate: payout.created,
          estimatedArrival: payout.arrival_date,
          method: payout.method,
          application_fee_amount: payout.application_fee_amount,
          status: payout.status,
        };
      });

      return c.json({
        message: "Organizer payout schedules fetched successfully",
        payload: payoutSchedules,
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error getting organizer payout schedules", {
        module: "organizer",
        action: "handler:getOrganizerPayoutSchedules",
        error: err,
        organizerId: organizerId,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
