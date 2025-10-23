import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import { OrganizerService } from "@/db/services/organizer.service";
import StatusCodes from "@/config/status-codes";
import StripeService from "@/lib/stripe";
import { OrganizerPlatformBalanceService } from "@/db/services/organizer-platform-balance.service";

const MIN_TOPUP_AMOUNT = 100; // $1.00
const MAX_TOPUP_AMOUNT = 1000000; // $10,000.00

/**
 * Add funds to organizer's platform balance for payroll
 * This keeps funds on the platform instead of transferring to their connected account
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
        // Charge the user's card (payment stays on platform)
        const paymentIntent = await stripe.stripe.paymentIntents.create({
          amount,
          currency: (organizer.currency || "USD").toLowerCase(),
          customer: user.stripeCustomerId,
          payment_method: paymentMethodId,
          confirm: true,
          description: `Platform balance topup for ${organizer.name}`,
          metadata: {
            organizerId,
            userId: user.id,
            type: "platform_balance_topup",
            note: note || "",
          },
          automatic_payment_methods: {
            enabled: false,
          },
        });

        if (paymentIntent.status !== "succeeded") {
          throw new Error(`Payment failed with status: ${paymentIntent.status}`);
        }

        // Add funds to organizer's platform balance
        const newBalance = await OrganizerPlatformBalanceService.addFunds(
          organizerId,
          amount,
          note || `Topup via card ending in ${paymentMethodId.slice(-4)}`,
        );

        logger.info("Platform balance topup successful:", {
          module: "organizer",
          action: "handler:postOrganizerPlatformTopup:success",
          organizerId,
          amount,
          newBalance,
          paymentIntentId: paymentIntent.id,
        });

        return c.json(
          {
            message: "Funds added successfully",
            payload: {
              amount,
              newBalance,
              currency: organizer.currency || "USD",
              paymentIntentId: paymentIntent.id,
            },
          },
          StatusCodes.HTTP_200_OK,
        );
      } catch (stripeError: any) {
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
