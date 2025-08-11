import factory from "@/lib/factory";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { customZValidator } from "@/middlewares";
import { z } from "zod";
import { REGEX_PATTERNS } from "@/constants/regex-patterns";
import { EventTicketTransactionService } from "../../../../db/services/event-ticket-transaction.service";
import { TransactionStatus } from "../../../../db/schema";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";

// Helper to group by period
function groupKeyFn(date: Date, type: string) {
  if (type === "daily") {
    return date.toISOString().slice(0, 10); // YYYY-MM-DD
  } else if (type === "monthly") {
    return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0"); // YYYY-MM
  } else if (type === "yearly") {
    return String(date.getFullYear());
  } else {
    throw new Error("Invalid type");
  }
}

export const getOrganizerRevenueAnalyticsHandler = factory.createHandlers(
  PermissionGuards.analytics.read({ enforceOrganizerLevel: true }),
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid("organizerId must be a valid UUID"),
    }),
  ),
  customZValidator(
    "query",
    z.object({
      fromDate: z
        .string()
        .regex(REGEX_PATTERNS.MM_DD_YYYY_DATE, "fromDate must be in MM-DD-YYYY format")
        .transform((val) => {
          const [month, day, year] = val.split("-");
          return new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
        }),
      toDate: z
        .string()
        .regex(REGEX_PATTERNS.MM_DD_YYYY_DATE, "toDate must be in MM-DD-YYYY format")
        .transform((val) => {
          const [month, day, year] = val.split("-");
          return new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
        }),
      type: z.enum(["daily", "monthly", "yearly"]),
    }),
  ),
  async (c) => {
    try {
      // Get organizerId from params (validated)
      const { organizerId } = c.req.valid("param");
      const { fromDate, toDate, type } = c.req.valid("query");

      // Fetch all transactions for the organizer in the date range with correct statuses
      const allTransactions = await EventTicketTransactionService.getByOrganizerId(organizerId, {
        page: 1,
        limit: 10000, // Large limit to get all for analytics; consider pagination for very large datasets
        fromDate,
        toDate,
      });

      // Only include completed or partially_refunded
      const filtered = allTransactions.transactions.filter(
        (tx) =>
          tx.status === TransactionStatus.COMPLETED ||
          tx.status === TransactionStatus.PARTIALLY_REFUNDED,
      );

      const revenueMap: Record<string, number> = {};
      // Only consider organizerShare for revenue, subtract refundAmount for partially refunded
      for (const tx of filtered) {
        const key = groupKeyFn(new Date(tx.createdAt), type);
        let revenue = tx.organizerShare || 0;
        if (tx.status === TransactionStatus.PARTIALLY_REFUNDED) {
          revenue -= tx.refundAmount || 0;
        }
        revenueMap[key] = (revenueMap[key] || 0) + revenue;
      }

      // Format as array
      const results = Object.entries(revenueMap)
        .map(([period, revenue]) => ({ period, revenue }))
        .sort((a, b) => a.period.localeCompare(b.period));

      return c.json({
        message: "Organizer revenue analytics fetched successfully",
        payload: results,
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error fetching organizer revenue analytics", {
        error: err,
        module: "analytics",
        action: "handler:getOrganizerRevenueAnalyticsHandler",
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
