import factory from "@/lib/factory";
import { enforceEnvironmentMiddleware } from "@/middlewares/enforce-environment.middleware";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import { customZValidator } from "@/middlewares";
import { postSimulatePayoutSchema } from "@/modules/payments/payment.schema";
import { OrganizerService } from "@/db/services/organizer.service";
import StatusCodes from "@/config/status-codes";
import Stripe from "@/lib/stripe";

/**
 * Simulate a payout for an organizer
 */
export const postSimulatePayout = factory.createHandlers(
  enforceEnvironmentMiddleware(["development", "alpha"]),
  customZValidator("json", postSimulatePayoutSchema),
  async (c) => {
    const { organizerId, amount } = c.req.valid("json");
    try {
      const organizer = await OrganizerService.getById(organizerId);

      if (!organizer) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          message: "Organizer not found",
        });
      }

      const stripe = new Stripe();
      const response = await stripe.simulatePayout(organizer.stripeAccountId, amount * 100); // amount in cents;

      return c.json({
        message: "Payout simulated successfully",
        payload: response,
      });
    } catch (err: any) {
      if (err instanceof HTTPException) {
        throw err;
      }

      if (err.code === "balance_insufficient") {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Insufficient balance",
            errors: {
              amount: "Insufficient balance",
            },
          }),
        });
      }

      logger.error("Error simulating payout", {
        module: "payments",
        action: "handler:postSimulatePayout",
        error: err,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
