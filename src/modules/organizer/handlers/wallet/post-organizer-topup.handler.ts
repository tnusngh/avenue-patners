import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import { OrganizerService } from "@/db/services/organizer.service";
import { UserService } from "@/db/services/user.service";
import StatusCodes from "@/config/status-codes";
import StripeService from "@/lib/stripe";
import { OrganizerTopupsService } from "@/db/services/organizer-topups.service";
import { TopupStatus } from "@/db/schema";

const MIN_TOPUP_AMOUNT = 100; // $1.00 in cents
const MAX_TOPUP_AMOUNT = 1000000; // $10,000.00 in cents

export const postOrganizerTopupHandler = factory.createHandlers(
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
      note: z.string().max(200, "Note cannot exceed 200 characters").optional(),
    }),
  ),
  async (c) => {
    const { organizerId } = c.req.valid("param");
    const { amount, paymentMethodId, note } = c.req.valid("json");

    try {
      // Get organizer and validate
      const organizer = await OrganizerService.getById(organizerId);

      if (!organizer) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "Organizer not found" }),
        });
      }

      // Check if organizer is Stripe onboarded
      if (!organizer.isStripeOnboarded || !organizer.stripeAccountId) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Organizer must complete Stripe onboarding before adding funds",
            errors: { organizer: "Stripe onboarding required" },
          }),
        });
      }

      // Get the user's stripe customer ID
      const user = c.var.user;
      if (!user?.stripeCustomerId) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "No Stripe customer ID found for user",
            errors: { user: "Stripe customer required" },
          }),
        });
      }

      const stripe = new StripeService();

      // Create a pending topup record
      const topup = await OrganizerTopupsService.create({
        organizerId,
        amount,
        currency: organizer.currency || "USD",
        stripePaymentMethodId: paymentMethodId,
        status: TopupStatus.PENDING,
        note: note || null,
      });

      logger.info("Created pending topup record:", {
        module: "organizer",
        action: "handler:postOrganizerTopup",
        topupId: topup.id,
        organizerId,
        amount,
      });

      try {
        // Create payment intent and transfer
        const { charge: paymentIntent, transfer } = await stripe.createChargeAndTransfer({
          amount,
          currency: organizer.currency || "USD",
          paymentMethodId,
          customerId: user.stripeCustomerId,
          connectedAccountId: organizer.stripeAccountId,
          description: note ? `Wallet top-up: ${note}` : "Wallet top-up",
          metadata: {
            organizerId,
            topupId: topup.id,
            userId: user.id,
          },
        });

        // Update topup record with success
        await OrganizerTopupsService.update(topup.id, {
          status: TopupStatus.COMPLETED,
          stripeChargeId: paymentIntent.id,
          stripeTransferId: transfer.id,
        });

        logger.audit("Topup completed successfully:", {
          module: "organizer",
          action: "handler:postOrganizerTopup",
          topupId: topup.id,
          organizerId,
          amount,
          paymentIntentId: paymentIntent.id,
          transferId: transfer.id,
        });

        return c.json({
          status: "success",
          payload: {
            topup: {
              id: topup.id,
              amount,
              currency: organizer.currency || "USD",
              status: TopupStatus.COMPLETED,
              note: note || null,
              createdAt: topup.createdAt,
            },
            message: "Funds added successfully to your wallet",
          },
        });
      } catch (stripeError: any) {
        // Update topup record with failure
        const errorMessage = stripeError?.message || "Stripe charge failed";
        await OrganizerTopupsService.update(topup.id, {
          status: TopupStatus.FAILED,
          errorMessage,
        });

        logger.error("Topup failed:", {
          module: "organizer",
          action: "handler:postOrganizerTopup",
          topupId: topup.id,
          organizerId,
          amount,
          error: stripeError,
        });

        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Payment failed",
            errors: { payment: errorMessage },
          }),
        });
      }
    } catch (error) {
      logger.error("Error processing topup:", {
        module: "organizer",
        action: "handler:postOrganizerTopup",
        error,
        organizerId,
        amount,
      });

      if (error instanceof HTTPException) {
        throw error;
      }

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Failed to process topup",
          errors: { topup: "Unable to process topup request" },
        }),
      });
    }
  },
);
