import factory from "@/lib/factory";
import { PermissionGuards } from "../../../middlewares";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "../../../config/status-codes";
import logger from "../../../lib/logger";
import StripeService from "../../../lib/stripe";

export const getStripeTerminalTokenHandler = factory.createHandlers(
  PermissionGuards.events.tickets.walkin(),
  async (c) => {
    try {
      const stripeService = new StripeService();

      const terminalConnectionToken = await stripeService.createTerminalConnectionToken();

      return c.json({
        message: "Stripe terminal token created successfully",
        payload: {
          terminalConnectionToken: terminalConnectionToken.secret,
        },
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error creating stripe terminal token", {
        module: "payments",
        error: err,
        action: "handler:getStripeTerminalTokenHandler",
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
