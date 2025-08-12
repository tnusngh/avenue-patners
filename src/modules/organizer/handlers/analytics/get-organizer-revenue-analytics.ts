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
import { Timezones } from "@/constants/timezones-enum";

/**
 * Converts a date to UTC time representing midnight in the specified timezone
 *
 * Example: For date "2025-08-11" in "Pacific/Honolulu":
 * - Input: Aug 11, 2025 (any time)
 * - Output: UTC time when it's midnight Aug 11 in Honolulu (Aug 11 10:00 UTC)
 */
function convertTimezoneToUTC(date: Date, timezone: string): Date {
  try {
    const year = date.getFullYear();
    const month = date.getMonth();
    const day = date.getDate();

    // Create midnight in the target timezone using a simple approach
    // We construct an ISO string and let the Date constructor handle timezone conversion
    const dateString = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

    // Create two dates: one assuming the date is in UTC, one in local time
    const utcMidnight = new Date(`${dateString}T00:00:00.000Z`);
    const localMidnight = new Date(`${dateString}T00:00:00.000`);

    // Calculate what time it would be in the target timezone
    const targetTimezoneTime = new Date(
      utcMidnight.toLocaleString("en-US", { timeZone: timezone }),
    );
    const utcTime = new Date(utcMidnight.toLocaleString("en-US", { timeZone: "UTC" }));

    // Calculate the offset between UTC and target timezone
    const offsetMs = utcTime.getTime() - targetTimezoneTime.getTime();

    // Apply the offset to get the UTC time that represents midnight in target timezone
    return new Date(localMidnight.getTime() + offsetMs);
  } catch (error) {
    logger.warn("Timezone conversion failed, using input date as-is", {
      module: "analytics",
      action: "convertTimezoneToUTC",
      timezone,
      error,
    });
    return date;
  }
}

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
    }),
  ),
  async (c) => {
    try {
      // Get organizerId from params (validated)
      const { organizerId } = c.req.valid("param");
      const { fromDate, toDate, type, timezone } = c.req.valid("query");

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
      const utcFromDate = convertTimezoneToUTC(fromDate, timezone);
      const utcToDate = convertTimezoneToUTC(toDate, timezone);

      // Fetch all transactions for the organizer in the date range with correct statuses
      const allTransactions = await EventTicketTransactionService.getByOrganizerId(organizerId, {
        fromDate: utcFromDate,
        toDate: utcToDate,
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
        const key = groupKeyFn(new Date(tx.createdAt), type, timezone);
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
