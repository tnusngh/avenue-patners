import factory from "@/lib/factory";
import { enforceAuthMiddleware, customZValidator, getUserMiddleware } from "@/middlewares";
import { postSimulatePaymentIntentSchema } from "../payment.schema";
import StripeService from "@/lib/stripe";
import logger from "@/lib/logger";
import { enforceEnvironmentMiddleware } from "@/middlewares/enforce-environment.middleware";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";

export const postSimulatePaymentIntent = factory.createHandlers(
  enforceEnvironmentMiddleware(["development", "alpha"]),
  getUserMiddleware,
  enforceAuthMiddleware,
  customZValidator(
    "query",
    z.object({
      status: z.enum(["success", "failure"]),
    }),
  ),
  customZValidator("json", postSimulatePaymentIntentSchema),
  async (c) => {
    try {
      const { stripeIntentId } = c.req.valid("json");
      const { status } = c.req.valid("query");
      const stripeService = new StripeService();

      if (status === "success") {
        const response = await stripeService.simulatePaymentIntentState(
          stripeIntentId,
          "pm_card_visa",
        );

        logger.audit("Payment intent simulated successfully", {
          module: "stripe",
          action: "stripe:simulatePaymentIntent",
          response,
        });

        return c.json(
          {
            message: "Payment intent simulated successfully",
            payload: response,
          },
          200,
        );
      } else if (status === "failure") {
        const response = await stripeService.simulatePaymentIntentState(
          stripeIntentId,
          "pm_card_chargeDeclined",
        );

        logger.audit("Payment intent simulated successfully", {
          module: "stripe",
          action: "stripe:simulatePaymentIntent",
          response,
        });

        return c.json(
          {
            message: "Payment intent simulated successfully",
            payload: response,
          },
          200,
        );
      }

      // if status is not success or failure, throw an error
      throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
        res: c.json({
          message: "You can only set the status to success or failure",
        }),
      });
    } catch (err: any) {
      if (err instanceof HTTPException) {
        throw err;
      }

      if (err?.code === "payment_intent_unexpected_state") {
        return c.json(
          {
            message: err?.message || "Payment intent is already simulated",
          },
          StatusCodes.HTTP_400_BAD_REQUEST,
        );
      }

      if (err?.code === "card_declined") {
        return c.json(
          {
            message: "Payment intent simulated successfully",
          },
          200,
        );
      }

      logger.error("Error simulating payment intent", {
        module: "stripe",
        action: "stripe:simulatePaymentIntent",
        error: err,
      });
      throw err;
    }
  },
);
