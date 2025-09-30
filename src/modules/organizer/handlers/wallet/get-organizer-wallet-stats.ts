import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import { OrganizerService } from "@/db/services/organizer.service";
import StatusCodes from "@/config/status-codes";
import Stripe from "@/lib/stripe";

export const getOrganizerWalletStats = factory.createHandlers(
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
      const stripeBalance = await stripe.getConnectAccountBalance(organizer.stripeAccountId);
      const pendingBalance = stripeBalance?.pending?.reduce((acc, curr) => acc + curr.amount, 0);
      const availableBalance = stripeBalance?.available?.reduce(
        (acc, curr) => acc + curr.amount,
        0,
      );
      const balance = pendingBalance + availableBalance || 0;

      // Get bank accounts and payout schedule
      const bankAccounts = await stripe.getConnectAccountBankAccounts(organizer.stripeAccountId);
      const payoutSchedule = await stripe.getConnectAccountPayoutSchedule(
        organizer.stripeAccountId,
      );

      // Get first bank account
      const bankAccount = bankAccounts.find((account) => account.object === "bank_account");
      const bankAccountData = bankAccount
        ? {
            bankName: (bankAccount as any).bank_name,
            last4: bankAccount.last4,
          }
        : null;

      return c.json({
        message: "Organizer wallet basic details fetched successfully",
        payload: {
          totalRevenue: organizer?.stats?.totalRevenueAmount,
          totalRefundAmount: organizer?.stats?.totalRefundAmount,
          balance,
          availableBalance: availableBalance,
          bankAccount: bankAccountData,
          payoutSchedule: {
            schedule: payoutSchedule.payoutSchedule,
            delay: payoutSchedule.payoutDelay,
            nextPayoutAmount: payoutSchedule.nextPayoutAmount,
          },
        },
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error getting organizer wallet basic details", {
        module: "organizer",
        action: "handler:getOrganizerWalletStats",
        error: err,
        organizerId: organizerId,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
