import factory from "@/lib/factory";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { customZValidator } from "@/middlewares";
import { z } from "zod";
import { REGEX_PATTERNS } from "@/constants/regex-patterns";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";
import { TransactionStatus } from "@/db/schema";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";
import { Timezones } from "@/constants/timezones-enum";
import { fromZonedTime } from "date-fns-tz";

// Helper to convert UTC date to timezone and group by period
function groupKeyFn(utcDate: Date, type: string, timezone: string) {
  try {
    // Convert UTC date to the specified timezone
    const timezoneDate = new Date(utcDate.toLocaleString("en-US", { timeZone: timezone }));

    if (type === "daily") {
      return timezoneDate.toISOString().slice(0, 10); // YYYY-MM-DD
    } else if (type === "monthly") {
      return (
        timezoneDate.getFullYear() + "-" + String(timezoneDate.getMonth() + 1).padStart(2, "0")
      ); // YYYY-MM
    } else if (type === "yearly") {
      return String(timezoneDate.getFullYear());
    } else {
      throw new Error("Invalid type");
    }
  } catch (error) {
    // Fallback to UTC if timezone conversion fails
    logger.warn("Timezone conversion failed, falling back to UTC", {
      module: "analytics",
      action: "groupKeyFn",
      timezone,
      error,
    });
    if (type === "daily") {
      return utcDate.toISOString().slice(0, 10); // YYYY-MM-DD
    } else if (type === "monthly") {
      return utcDate.getFullYear() + "-" + String(utcDate.getMonth() + 1).padStart(2, "0"); // YYYY-MM
    } else if (type === "yearly") {
      return String(utcDate.getFullYear());
    } else {
      throw new Error("Invalid type");
    }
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
      timezone: z.nativeEnum(Timezones, {
        required_error: "Timezone is required",
        message: "Please select a valid timezone",
      }),
      sortBy: z.enum(["asc", "desc"]).optional(),
      eventId: z.string().uuid("eventId must be a valid UUID").optional(),
    }),
  ),
  async (c) => {
    try {
      // Get organizerId from params (validated)
      const { organizerId } = c.req.valid("param");
      const { fromDate, toDate, type, timezone, eventId, sortBy } = c.req.valid("query");

      /**
       * UTC time is -> 12th Aug
       * Indian time is -> 12th Aug
       * Honolulu time is -> 11th Aug
       *
       * Date -> 08-11-2025
       * Now the timezone is Pacific/Honolulu
       * Now we convert it to midnight dates -> 11th Aug 00:00:00 to 12th Aug 00:00:00
       * Now we convert it to UTC -> 11th Aug 08:00:00 to 12th Aug 08:00:00
       *
       * Now we have the dates in UTC timezone. Calculate dates based on this
       */

      // Convert the input dates from the specified timezone to UTC for database queries
      // This ensures we query the correct date range in UTC time
      const utcFromDate = fromZonedTime(fromDate, timezone);
      const utcToDate = fromZonedTime(toDate, timezone);

      let allTransactions;

      if (eventId) {
        allTransactions = await EventTicketTransactionService.getByEventId(eventId, {
          fromDate: utcFromDate,
          toDate: utcToDate,
        });
      } else {
        // Fetch all transactions for the organizer in the date range with correct statuses
        allTransactions = await EventTicketTransactionService.getByOrganizerId(organizerId, {
          fromDate: utcFromDate,
          toDate: utcToDate,
        });
      }

      // Only include completed or partially_refunded
      const filtered = allTransactions.transactions.filter(
        (tx) =>
          tx.status === TransactionStatus.COMPLETED ||
          tx.status === TransactionStatus.PARTIALLY_REFUNDED,
      );

      const revenueMap: Record<string, number> = {};
      const ticketsSoldMap: Record<string, number> = {};
      // Only consider organizerShare for revenue, subtract refundAmount for partially refunded
      for (const tx of filtered) {
        const key = groupKeyFn(new Date(tx.createdAt), type, timezone);
        let revenue = tx.organizerShare || 0;
        if (tx.status === TransactionStatus.PARTIALLY_REFUNDED) {
          revenue -= tx.refundAmount || 0;
        }
        revenueMap[key] = (revenueMap[key] || 0) + revenue;

        // Track tickets sold - calculate from tickets array
        const ticketQuantity =
          tx.tickets?.reduce((sum: number, ticket: any) => {
            return sum + (ticket.quantity || 0);
          }, 0) || 0;
        ticketsSoldMap[key] = (ticketsSoldMap[key] || 0) + ticketQuantity;
      }

      // Format as array
      const results = Object.entries(revenueMap)
        .map(([period, revenue]) => ({
          period,
          revenue,
          ticketsSold: ticketsSoldMap[period] || 0,
        }))
        .sort((a, b) => {
          if (sortBy === "desc") {
            return b.period.localeCompare(a.period);
          } else {
            return a.period.localeCompare(b.period);
          }
        });

      return c.json({
        message: "Organizer revenue analytics fetched successfully",
        payload: results,
        timezone,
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
