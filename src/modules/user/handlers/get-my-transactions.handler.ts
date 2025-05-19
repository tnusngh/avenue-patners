import factory from "@/lib/factory";
import { enforceAuthMiddleware, getUserMiddleware } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";

export const getMyTransactionsHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  async (c) => {
    try {
      const userId = c.var.user.id;

      const transactions = await EventTicketTransactionService.getByCustomerId(userId);

      return c.json({
        message: "Transactions fetched successfully",
        payload: {
          events: transactions,
        },
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
