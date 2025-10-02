import factory from "@/lib/factory";
import { enforceAuthMiddleware, getUserMiddleware, customZValidator } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";
import { z } from "zod";

export const getMyTransactionsHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  customZValidator(
    "query",
    z.object({
      searchQuery: z.string().optional(),
      sortBy: z
        .enum(["createdAt", "transactionAmount", "transactionNumber", "status", "paymentMethod"])
        .optional(),
      sortOrder: z.enum(["asc", "desc"]).optional(),
    }),
  ),
  async (c) => {
    try {
      const userId = c.var.user.id;
      const { searchQuery, sortBy, sortOrder } = c.req.valid("query");

      const transactions = await EventTicketTransactionService.getByCustomerId(userId, {
        ...(searchQuery !== undefined && { searchQuery }),
        ...(sortBy !== undefined && { sortBy }),
        ...(sortOrder !== undefined && { sortOrder }),
        withQrs: true,
      });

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
