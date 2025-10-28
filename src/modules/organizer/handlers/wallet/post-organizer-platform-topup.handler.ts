import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import { OrganizerService } from "@/db/services/organizer.service";
import StatusCodes from "@/config/status-codes";
import StripeService from "@/lib/stripe";
import { db } from "@/db/connection";
import { payrollTransactionsTable, PayrollTransactionStatus } from "@/db/schema";

const MIN_TOPUP_AMOUNT = 100; // $1.00
const MAX_TOPUP_AMOUNT = 1000000; // $10,000.00

/**
 * Add funds to organizer's Stripe account for payroll
 * Money goes directly to organizer's connected account for payroll use
 *
 * @route POST /organizer/:organizerId/wallet/platform-topup
 * @access Requires payouts.read permission
 */
export const postOrganizerPlatformTopupHandler = factory.createHandlers(
  PermissionGuards.payments.payouts.read(),
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
    }),
  ),
  customZValidator(
    "json",
    z.object({
      amount: z
        .number()
        .min(MIN_TOPUP_AMOUNT, "Amount must be at least $1.00")
        .max(MAX_TOPUP_AMOUNT, "Amount cannot exceed $10,000.00"),
      paymentMethodId: z.string().min(1, "Payment method is required"),
      note: z.string().max(500).optional(),
    }),
  ),
  async (c) => {
    const { organizerId } = c.req.valid("param");
    const { amount, paymentMethodId, note } = c.req.valid("json");

    try {
      // Get organizer
      const organizer = await OrganizerService.getById(organizerId);
      if (!organizer) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "Organizer not found" }),
        });
      }

      // Get user
      const user = c.var.user;
      if (!user?.stripeCustomerId) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "No Stripe customer ID found",
            errors: { user: "Stripe customer required" },
          }),
        });
      }

      const stripe = new StripeService();

      logger.info("Processing platform balance topup:", {
        module: "organizer",
        action: "handler:postOrganizerPlatformTopup",
        organizerId,
        amount,
      });

      try {
        // First, verify the organizer's Stripe account is properly configured
        const stripeService = new StripeService();
        const accountDetails = await stripeService.getConnectedAccountDetails(
          organizer.stripeAccountId,
        );

        logger.info("Organizer Stripe account details:", {
          module: "organizer",
          action: "handler:postOrganizerPlatformTopup:accountCheck",
          organizerId,
          stripeAccountId: organizer.stripeAccountId,
          chargesEnabled: accountDetails.charges_enabled,
          payoutsEnabled: accountDetails.payouts_enabled,
          detailsSubmitted: accountDetails.details_submitted,
          capabilities: accountDetails.capabilities,
        });

        // Calculate 3% fee for the platform
        const platformFeePercentage = 0.035; // 3.5%
        const platformFee = Math.ceil(amount * platformFeePercentage);
        const totalAmount = amount + platformFee;

        logger.info("Calculating platform fee for topup:", {
          module: "organizer",
          action: "handler:postOrganizerPlatformTopup:calculateFee",
          organizerId,
          originalAmount: amount,
          platformFee,
          totalAmount,
          feePercentage: platformFeePercentage,
        });

        // Charge the user's card with 3% platform fee
        // We'll charge the full amount to the platform account, then transfer only the original amount to organizer
        const paymentIntent = await stripe.stripe.paymentIntents.create({
          amount: totalAmount, // Charge user the full amount including fee
          currency: (organizer.currency || "USD").toLowerCase(),
          customer: user.stripeCustomerId,
          payment_method: paymentMethodId,
          confirm: true,
          description: `Platform balance topup for ${organizer.name} (incl. 3.5% fee)`,
          payment_method_types: ["card"],
          // Don't use transfer_data here - we'll handle the transfer separately
          metadata: {
            organizerId,
            userId: user.id,
            type: "platform_balance_topup",
            note: note || "",
            originalAmount: amount.toString(),
            platformFee: platformFee.toString(),
            totalAmount: totalAmount.toString(),
          },
        });

        if (paymentIntent.status !== "succeeded") {
          // Create failed transaction record in payroll_transactions
          await db.insert(payrollTransactionsTable).values({
            organizerId,
            memberId: null, // Topups don't have specific members
            amount: amount.toString(),
            currency: (organizer.currency || "USD").toLowerCase(),
            status: PayrollTransactionStatus.FAILED,
            description: "Wallet Top-up",
            paymentBatch: crypto.randomUUID(), // Each topup gets its own batch
            paymentPeriod: null,
            notes: note || `Topup via card ending in ${paymentMethodId.slice(-4)}`,
            error: `Payment failed with status: ${paymentIntent.status}`,
            stripeCharges: [
              typeof paymentIntent.latest_charge === "string"
                ? paymentIntent.latest_charge
                : paymentIntent.latest_charge?.id || paymentIntent.id,
            ],
            processedAt: new Date(),
          });

          logger.error("Payment intent failed:", {
            module: "organizer",
            action: "handler:postOrganizerPlatformTopup:paymentFailed",
            organizerId,
            paymentIntentId: paymentIntent.id,
            status: paymentIntent.status,
            lastPaymentError: paymentIntent.last_payment_error,
          });
          throw new Error(`Payment failed with status: ${paymentIntent.status}`);
        }

        // Now transfer only the original amount to the organizer's account
        // The platform keeps the 3% fee
        const transfer = await stripe.stripe.transfers.create({
          amount: amount, // Only transfer the original amount, not the fee
          currency: (organizer.currency || "USD").toLowerCase(),
          destination: organizer.stripeAccountId,
          description: `Topup for ${organizer.name}`,
          metadata: {
            organizerId,
            userId: user.id,
            type: "platform_balance_topup",
            originalAmount: amount.toString(),
            platformFee: platformFee.toString(),
            paymentIntentId: paymentIntent.id,
          },
        });

        // Create successful transaction record in payroll_transactions
        const topupRecord = await db
          .insert(payrollTransactionsTable)
          .values({
            organizerId,
            memberId: null, // Topups don't have specific members
            amount: amount.toString(),
            currency: (organizer.currency || "USD").toLowerCase(),
            status: PayrollTransactionStatus.SUCCESS,
            stripeTransferId: transfer.id,
            description: "Wallet Top-up",
            paymentBatch: crypto.randomUUID(), // Each topup gets its own batch
            paymentPeriod: null,
            notes: note || `Topup via card ending in ${paymentMethodId.slice(-4)}`,
            stripeCharges: [
              typeof paymentIntent.latest_charge === "string"
                ? paymentIntent.latest_charge
                : paymentIntent.latest_charge?.id || paymentIntent.id,
            ],
            processedAt: new Date(),
          })
          .returning();

        logger.info("Payment intent created:", {
          module: "organizer",
          action: "handler:postOrganizerPlatformTopup:paymentIntent",
          organizerId,
          paymentIntentId: paymentIntent.id,
          status: paymentIntent.status,
          amount: paymentIntent.amount,
          currency: paymentIntent.currency,
          transferData: paymentIntent.transfer_data,
        });

        if (paymentIntent.status !== "succeeded") {
          logger.error("Payment intent failed:", {
            module: "organizer",
            action: "handler:postOrganizerPlatformTopup:paymentFailed",
            organizerId,
            paymentIntentId: paymentIntent.id,
            status: paymentIntent.status,
            lastPaymentError: paymentIntent.last_payment_error,
          });
          throw new Error(`Payment failed with status: ${String(paymentIntent.status)}`);
        }

        // Money is now in organizer's Stripe account (no platform balance tracking needed)

        logger.info("Stripe account topup successful with 3.5% platform fee:", {
          module: "organizer",
          action: "handler:postOrganizerPlatformTopup:success",
          organizerId,
          amountToOrganizer: amount,
          platformFee,
          totalCharged: totalAmount,
          paymentIntentId: paymentIntent.id,
          transferId: transfer.id,
          note: "Platform keeps 3.5% fee, organizer gets original amount",
        });

        return c.json(
          {
            message: "Funds added to your Stripe account successfully",
            payload: {
              amount, // Amount that goes to organizer's account
              platformFee, // 3.5% fee charged to organizer
              totalCharged: totalAmount, // Total amount charged to organizer's card
              currency: organizer.currency || "USD",
              paymentIntentId: paymentIntent.id,
              transferId: transfer.id,
              transactionId: topupRecord[0]?.id, // Database transaction record ID
              feeBreakdown: {
                originalAmount: amount,
                platformFeePercentage: "3.5%",
                platformFee,
                totalCharged: totalAmount,
              },
            },
          },
          StatusCodes.HTTP_200_OK,
        );
      } catch (stripeError: any) {
        // Create failed transaction record for Stripe errors
        try {
          await db.insert(payrollTransactionsTable).values({
            organizerId,
            memberId: null, // Topups don't have specific members
            amount: amount.toString(),
            currency: (organizer.currency || "USD").toLowerCase(),
            status: PayrollTransactionStatus.FAILED,
            description: "Wallet Top-up",
            paymentBatch: crypto.randomUUID(), // Each topup gets its own batch
            paymentPeriod: null,
            notes: note || `Topup via card ending in ${paymentMethodId.slice(-4)}`,
            error: stripeError?.message || "Payment processing failed",
            processedAt: new Date(),
          });
        } catch (dbError) {
          logger.error("Failed to create transaction record:", {
            module: "organizer",
            action: "handler:postOrganizerPlatformTopup:dbError",
            error: dbError,
          });
        }

        logger.error("Stripe payment failed:", {
          module: "organizer",
          action: "handler:postOrganizerPlatformTopup:stripeError",
          error: stripeError,
          errorCode: stripeError?.code,
        });

        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Payment failed",
            errors: {
              stripe: stripeError?.message || "Payment processing failed",
            },
          }),
        });
      }
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }

      logger.error("Error in postOrganizerPlatformTopupHandler:", {
        module: "organizer",
        action: "handler:postOrganizerPlatformTopup",
        error,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
