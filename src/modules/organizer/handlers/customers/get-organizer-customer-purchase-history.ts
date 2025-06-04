import factory from "@/lib/factory";
import {
  customZValidator,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  getUserMiddleware,
} from "@/middlewares";
import { z } from "zod";
import { enforceSameOrganizer } from "@/middlewares/enforce-same-organizer.middleware";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";

export const getOrganizerCustomerPurchaseHistory = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
      customerId: z.string().uuid(),
    }),
  ),
  enforceSameOrganizer("params", "organizerId"),
  async (c) => {
    const { organizerId, customerId } = c.req.valid("param");
    try {
      const transactions = await EventTicketTransactionService.getByOrganizerAndCustomerId(
        organizerId,
        customerId,
      );

      return c.json({
        message: "Customer purchase history fetched successfully",
        payload: transactions,
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error getting customer purchase history", {
        module: "organizer",
        action: "handler:getOrganizerCustomerPurchaseHistory",
        customerId,
        organizerId,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
