import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import { OrganizerService } from "@/db/services/organizer.service";
import StatusCodes from "@/config/status-codes";
import StripeService from "@/lib/stripe";

export const deleteOrganizerPaymentMethodHandler = factory.createHandlers(
  PermissionGuards.payments.payouts.read(),
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
      paymentMethodId: z.string(),
    }),
  ),
  async (c) => {
    const { organizerId, paymentMethodId } = c.req.valid("param");

    try {
      const organizer = await OrganizerService.getById(organizerId);

      if (!organizer) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "Organizer not found" }),
        });
      }

      const stripe = new StripeService();
      await stripe.detachPaymentMethod(paymentMethodId);

      logger.audit("Payment method deleted:", {
        module: "organizer",
        action: "handler:deleteOrganizerPaymentMethod",
        organizerId,
        userId: c.var.user?.id,
        paymentMethodId,
      });

      return c.json({
        status: "success",
        payload: {
          message: "Payment method deleted successfully",
        },
      });
    } catch (error) {
      logger.error("Error deleting payment method:", {
        module: "organizer",
        action: "handler:deleteOrganizerPaymentMethod",
        error,
        organizerId,
        paymentMethodId,
      });

      if (error instanceof HTTPException) {
        throw error;
      }

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Failed to delete payment method",
          errors: { paymentMethod: "Unable to delete payment method" },
        }),
      });
    }
  },
);
