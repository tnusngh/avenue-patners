import factory from "@/lib/factory";
import { z } from "zod";
import { customZValidator, PermissionGuards } from "@/middlewares";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";

export const getOrganizerEventSaleHandler = factory.createHandlers(
  PermissionGuards.payments.read(),
  customZValidator(
    "param",
    z.object({
      transactionId: z.string().uuid(),
    }),
  ),
  async (c) => {
    const { transactionId } = c.req.valid("param");

    try {
      const transaction = await EventTicketTransactionService.getById(transactionId, {
        withIntent: false,
        withEvent: true,
        withCart: true,
        withCheckins: true,
        withQrs: true,
      });

      if (!transaction) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "Transaction not found" }),
        });
      }

      return c.json({ message: "Transaction fetched successfully", payload: transaction });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error fetching organizer event ticket transaction:", {
        module: "organizer",
        action: "handler:getOrganizerEventTicketTransactionHandler",
        error: err,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal Server Error" }),
      });
    }
  },
);
