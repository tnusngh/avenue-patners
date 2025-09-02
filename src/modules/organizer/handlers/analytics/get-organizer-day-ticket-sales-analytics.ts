import factory from "@/lib/factory";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { customZValidator } from "@/middlewares";
import { z } from "zod";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";
import { TransactionStatus } from "@/db/schema";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";
import { Timezones } from "@/constants/timezones-enum";

// Helper to get day of week from UTC date in specified timezone
function getDayOfWeek(utcDate: Date, timezone: string): string {
  const dayNames = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  try {
    // Convert UTC date to the specified timezone
    const timezoneDate = new Date(utcDate.toLocaleString("en-US", { timeZone: timezone }));
    return dayNames[timezoneDate.getDay()];
  } catch (error) {
    // Fallback to UTC if timezone conversion fails
    logger.warn("Timezone conversion failed, falling back to UTC", {
      module: "analytics",
      action: "getDayOfWeek",
      timezone,
      error,
    });
    return dayNames[utcDate.getDay()];
  }
}

export const getOrganizerTicketSalesAnalyticsHandler = factory.createHandlers(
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
      timezone: z.nativeEnum(Timezones, {
        required_error: "Timezone is required",
        message: "Please select a valid timezone",
      }),
    }),
  ),
  async (c) => {
    try {
      // Get organizerId from params (validated)
      const { organizerId } = c.req.valid("param");
      const { timezone } = c.req.valid("query");

      // Fetch all transactions for the organizer (no date filters)
      const allTransactions = await EventTicketTransactionService.getByOrganizerId(organizerId, {});

      // Only include completed or partially_refunded transactions
      const filtered = allTransactions.transactions.filter(
        (tx) =>
          tx.status === TransactionStatus.COMPLETED ||
          tx.status === TransactionStatus.PARTIALLY_REFUNDED,
      );

      // Initialize day of week map with all days set to 0
      const dayOfWeekMap: Record<string, number> = {
        sunday: 0,
        monday: 0,
        tuesday: 0,
        wednesday: 0,
        thursday: 0,
        friday: 0,
        saturday: 0,
      };

      // Count tickets sold by day of week
      for (const tx of filtered) {
        const dayOfWeek = getDayOfWeek(new Date(tx.createdAt), timezone);

        // Calculate total tickets sold for this transaction
        let ticketsSold = 0;
        if (tx.tickets && Array.isArray(tx.tickets)) {
          ticketsSold = tx.tickets.reduce((sum, ticket) => sum + ticket.quantity, 0);
        }

        // For partially refunded transactions, subtract refunded tickets
        if (tx.status === TransactionStatus.PARTIALLY_REFUNDED && tx.refundAmount) {
          // Estimate refunded tickets based on refund amount vs transaction amount
          const refundRatio = tx.refundAmount / tx.transactionAmount;
          ticketsSold = Math.floor(ticketsSold * (1 - refundRatio));
        }

        dayOfWeekMap[dayOfWeek] += ticketsSold;
      }

      // Format as array matching the frontend payload structure
      const results = Object.entries(dayOfWeekMap).map(([day, ticketsSold]) => ({
        day,
        ticketsSold,
      }));

      return c.json({
        message: "Organizer ticket sales analytics fetched successfully",
        payload: results,
        timezone,
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error fetching organizer ticket sales analytics", {
        error: err,
        module: "analytics",
        action: "handler:getOrganizerTicketSalesAnalyticsHandler",
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
