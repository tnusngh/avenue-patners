import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";

export const getOrganizerCustomerPurchaseHistory = factory.createHandlers(
  PermissionGuards.customers.read(),
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
      customerId: z.string().uuid(),
    }),
  ),
  customZValidator(
    "query",
    z.object({
      searchQuery: z.string().optional(),
      withQrs: z
        .string()
        .transform((val) => val === "true")
        .optional(),
      sortBy: z
        .enum(["createdAt", "transactionAmount", "transactionNumber", "status", "paymentMethod"])
        .optional(),
      sortOrder: z.enum(["asc", "desc"]).optional(),
    }),
  ),
  async (c) => {
    const { organizerId, customerId } = c.req.valid("param");
    const { searchQuery, withQrs, sortBy, sortOrder } = c.req.valid("query");
    try {
      const transactions = await EventTicketTransactionService.getByOrganizerAndCustomerId(
        organizerId,
        customerId,
        {
          ...(searchQuery !== undefined && { searchQuery }),
          ...(withQrs !== undefined && { withQrs }),
          ...(sortBy !== undefined && { sortBy }),
          ...(sortOrder !== undefined && { sortOrder }),
        },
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
        sortBy,
        sortOrder,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
