import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import { OrganizerService } from "@/db/services/organizer.service";
import StatusCodes from "@/config/status-codes";
import StripeService from "@/lib/stripe";

export const postOrganizerSetupPaymentMethodIntentHandler = factory.createHandlers(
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

      // Get the user's stripe customer ID
      const user = c.var.user;
      if (!user?.stripeCustomerId) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({ message: "No Stripe customer ID found for user" }),
        });
      }
      console.log("creating setup intent", user);
      const stripe = new StripeService();
      const setupIntent = await stripe.createSetupIntent(user.stripeCustomerId);

      logger.audit("Setup intent created for payment method:", {
        module: "organizer",
        action: "handler:postOrganizerSetupPaymentMethodIntent",
        organizerId,
        userId: user.id,
        setupIntentId: setupIntent.id,
      });

      return c.json({
        status: "success",
        payload: {
          clientSecret: setupIntent.client_secret,
          setupIntentId: setupIntent.id,
        },
      });
    } catch (error) {
      logger.error("Error creating setup intent:", {
        module: "organizer",
        action: "handler:postOrganizerSetupPaymentMethodIntent",
        error,
        organizerId,
      });

      if (error instanceof HTTPException) {
        throw error;
      }

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Failed to create setup intent",
          errors: { setupIntent: "Unable to create setup intent" },
        }),
      });
    }
  },
);
