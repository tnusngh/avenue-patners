import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import { OrganizerService } from "@/db/services/organizer.service";
import StatusCodes from "@/config/status-codes";
import Stripe from "@/lib/stripe";
import { PayoutsService } from "@/db/services/payouts.service";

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

      if (!organizer.stripeAccountId) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Organizer does not have a Stripe account set up",
          }),
        });
      }

      const stripe = new Stripe();
      let stripeBalance: any;
      let bankAccounts: any[] = [];
      let payoutSchedule: any = null;
      const DAILY_LIMIT_CONNECTED_ACCOUNT = 3000 * 100;

      try {
        stripeBalance = await stripe.getConnectAccountBalance(organizer.stripeAccountId);
      } catch (stripeError: any) {
        logger.error("Failed to retrieve Stripe account balance", {
          module: "organizer",
          action: "handler:getOrganizerWalletStats",
          organizerId,
          stripeAccountId: organizer.stripeAccountId,
          errorCode: stripeError?.code,
          error: stripeError,
        });

        if (stripeError?.code === "account_invalid") {
          throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
            res: c.json({
              message: "Organizer's Stripe account is invalid or incomplete",
              errors: {
                stripeAccount:
                  "The Stripe account is invalid. Please complete Stripe onboarding or contact support.",
              },
            }),
          });
        }

        throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
          res: c.json({ message: "Failed to retrieve wallet information from Stripe" }),
        });
      }

      const payouts = await PayoutsService.getDailyInstantPayouts(organizerId);

      const remainingLimit = DAILY_LIMIT_CONNECTED_ACCOUNT - payouts.organizerTotal;

      const instantAvailableBalance = stripeBalance?.instant_available[0]?.net_available?.reduce(
        (acc: number, curr: any) => acc + curr.amount,
        0,
      );

      const netAvailableBalance = stripeBalance?.instant_available?.reduce(
        (acc: number, curr: any) => acc + curr.amount,
        0,
      );

      const pendingBalance = stripeBalance?.pending?.reduce(
        (acc: number, curr: any) => acc + curr.amount,
        0,
      );
      const availableBalance = stripeBalance?.available?.reduce(
        (acc: number, curr: any) => acc + curr.amount,
        0,
      );
      const balance = pendingBalance + availableBalance || 0;

      // Get bank accounts and payout schedule
      try {
        bankAccounts = await stripe.getConnectAccountBankAccounts(organizer.stripeAccountId);
        payoutSchedule = await stripe.getConnectAccountPayoutSchedule(organizer.stripeAccountId);
      } catch (error) {
        logger.error("Failed to retrieve bank account or payout schedule", {
          module: "organizer",
          action: "handler:getOrganizerWalletStats",
          organizerId,
          error,
        });
        // Non-critical error, continue with null values
        bankAccounts = [];
        payoutSchedule = null;
      }

      // Get first bank account
      const bankAccount = bankAccounts.find((account) => account.object === "bank_account");
      const bankAccountData = bankAccount
        ? {
            bankName: bankAccount.bank_name,
            last4: bankAccount.last4,
          }
        : null;

      return c.json({
        message: "Organizer wallet basic details fetched successfully",
        payload: {
          totalRevenue: organizer?.stats?.totalRevenueAmount,
          totalRefundAmount: organizer?.stats?.totalRefundAmount,
          instantAvailableBalance: instantAvailableBalance,
          balance,
          availableBalance: netAvailableBalance,
          remainingLimit: remainingLimit,
          bankAccount: bankAccountData,
          payoutSchedule: payoutSchedule
            ? {
                schedule: payoutSchedule.payoutSchedule,
                delay: payoutSchedule.payoutDelay,
                nextPayoutAmount: payoutSchedule.nextPayoutAmount,
              }
            : null,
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
