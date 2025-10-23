import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import { OrganizerService } from "@/db/services/organizer.service";
import StatusCodes from "@/config/status-codes";
import StripeService from "@/lib/stripe";

export const getOrganizerPaymentMethodsHandler = factory.createHandlers(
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
        return c.json({
          status: "success",
          payload: {
            paymentMethods: [],
          },
        });
      }

      const stripe = new StripeService();
      const paymentMethods = await stripe.getPaymentMethods(user.stripeCustomerId);

      logger.audit("Payment methods retrieved:", {
        module: "organizer",
        action: "handler:getOrganizerPaymentMethods",
        organizerId,
        userId: user.id,
        count: paymentMethods.length,
      });

      // Format payment methods for frontend
      const formattedPaymentMethods = paymentMethods.map((pm) => ({
        id: pm.id,
        type: pm.type,
        card: pm.card
          ? {
              brand: pm.card.brand,
              last4: pm.card.last4,
              expMonth: pm.card.exp_month,
              expYear: pm.card.exp_year,
            }
          : null,
      }));

      return c.json({
        status: "success",
        payload: {
          paymentMethods: formattedPaymentMethods,
        },
      });
    } catch (error) {
      logger.error("Error retrieving payment methods:", {
        module: "organizer",
        action: "handler:getOrganizerPaymentMethods",
        error,
        organizerId,
      });

      if (error instanceof HTTPException) {
        throw error;
      }

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Failed to retrieve payment methods",
          errors: { paymentMethods: "Unable to retrieve payment methods" },
        }),
      });
    }
  },
);
