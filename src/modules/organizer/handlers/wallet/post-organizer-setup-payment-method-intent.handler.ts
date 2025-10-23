import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import { OrganizerService } from "@/db/services/organizer.service";
import { UserService } from "@/db/services/user.service";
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

      // If no Stripe customer ID exists, create one automatically
      if (!user?.stripeCustomerId) {
        const stripe = new StripeService();
        const newStripeCustomer = await stripe.createCustomerId(user.id, {
          email: user.email || "",
          name: `${user.firstName || ""} ${user.lastName || ""}`.trim(),
          phoneNumber: user.phoneNumber,
        });

        if (!newStripeCustomer) {
          throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
            res: c.json({
              message: "Error creating stripe customer",
            }),
          });
        }

        // Update user in memory
        user.stripeCustomerId = newStripeCustomer;

        // Update user in database
        await UserService.update(user.id, {
          stripeCustomerId: newStripeCustomer,
        });

        logger.info("Created new Stripe customer for user:", {
          module: "organizer",
          action: "handler:postOrganizerSetupPaymentMethodIntent",
          userId: user.id,
          stripeCustomerId: newStripeCustomer,
        });
      }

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
