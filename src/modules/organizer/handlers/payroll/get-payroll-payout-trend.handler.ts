import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares/validate-request.middleware";
import { z } from "zod";
import { PayrollService } from "@/db/services/payroll.service";
import { OrganizerService } from "@/db/services/organizer.service";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { requirePermission } from "@/middlewares/enforce-permission.middleware";
import { PermissionKey } from "@/constants/permissions";
import { REGEX_PATTERNS } from "@/constants/regex-patterns";
import { Timezones } from "@/constants/timezones-enum";
import { convertTimezoneToUTC } from "@/lib/helpers";
import { startOfWeek } from "date-fns";

// Helper to convert UTC date to timezone and group by period
function groupKeyFn(utcDate: Date, period: string, timezone: string) {
  try {
    // Convert UTC date to the specified timezone
    const timezoneDate = new Date(utcDate.toLocaleString("en-US", { timeZone: timezone }));

    if (period === "month") {
      return timezoneDate.toISOString().slice(0, 10); // YYYY-MM-DD for daily
    } else if (period === "3months") {
      // Weekly data - return start of week
      const weekStart = startOfWeek(timezoneDate, { weekStartsOn: 0 }); // Sunday
      return weekStart.toISOString().slice(0, 10); // YYYY-MM-DD
    } else if (period === "year") {
      return (
        timezoneDate.getFullYear() + "-" + String(timezoneDate.getMonth() + 1).padStart(2, "0")
      ); // YYYY-MM for monthly
    } else {
      throw new Error("Invalid period");
    }
  } catch (error) {
    // Fallback to UTC if timezone conversion fails
    logger.warn("Timezone conversion failed, falling back to UTC", {
      module: "payroll",
      action: "groupKeyFn",
      timezone,
      error,
    });

    if (period === "month") {
      return utcDate.toISOString().slice(0, 10); // YYYY-MM-DD
    } else if (period === "3months") {
      const weekStart = startOfWeek(utcDate, { weekStartsOn: 0 });
      return weekStart.toISOString().slice(0, 10); // YYYY-MM-DD
    } else if (period === "year") {
      return utcDate.getFullYear() + "-" + String(utcDate.getMonth() + 1).padStart(2, "0"); // YYYY-MM
    } else {
      throw new Error("Invalid period");
    }
  }
}

// Route parameter schema
const organizerIdParamSchema = z.object({
  organizerId: z.string().uuid("Invalid organizer ID format"),
});

// Query parameter schema
const getPayrollPayoutTrendQuerySchema = z.object({
  period: z.enum(["month", "3months", "year"], {
    required_error: "Period is required",
    invalid_type_error: "Period must be one of: month, 3months, year",
  }),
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
  timezone: z.nativeEnum(Timezones, {
    required_error: "Timezone is required",
    message: "Please select a valid timezone",
  }),
});

/**
 * Get payout trend data for charts/graphs
 *
 * @route GET /organizer/:organizerId/payroll/payout-trend
 * @access Requires PAYROLL_READ permission (same as dashboard access)
 */
export const getPayrollPayoutTrendHandler = factory.createHandlers(
  requirePermission(PermissionKey.PAYROLL_READ),
  customZValidator("param", organizerIdParamSchema),
  customZValidator("query", getPayrollPayoutTrendQuerySchema),
  async (c) => {
    try {
      const { organizerId } = c.req.valid("param");
      const { fromDate, toDate, period, timezone } = c.req.valid("query");

      // Get organizer to retrieve currency
      const organizer = await OrganizerService.getById(organizerId, { serialize: true });

      if (!organizer) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "Organizer not found" }),
        });
      }

      // Convert the input dates from the specified timezone to UTC for database queries
      const utcFromDate = convertTimezoneToUTC(fromDate, timezone);
      const utcToDate = convertTimezoneToUTC(toDate, timezone);

      logger.info("Fetching payout trend data", {
        module: "payroll",
        action: "handler:getPayrollPayoutTrendHandler",
        organizerId,
        period,
        timezone,
        inputFromDate: fromDate,
        inputToDate: toDate,
        utcFromDate,
        utcToDate,
      });

      // Get all successful payroll transactions for the organizer in the date range
      const transactions = await PayrollService.getPayrollTransactionsByDateRange(organizerId, {
        fromDate: utcFromDate,
        toDate: utcToDate,
      });

      logger.info("Transactions fetched", {
        module: "payroll",
        action: "handler:getPayrollPayoutTrendHandler",
        organizerId,
        transactionCount: transactions.length,
      });

      // Group transactions by period and sum amounts
      const trendMap: Record<string, number> = {};

      for (const transaction of transactions) {
        // Use processedAt if available (when payment completed), otherwise use createdAt
        const transactionDate = transaction.processedAt || transaction.createdAt;
        const periodKey = groupKeyFn(new Date(transactionDate), period, timezone);

        // Convert amount from string to number (stored as decimal in DB)
        const amount = parseFloat(transaction.amount);

        if (!trendMap[periodKey]) {
          trendMap[periodKey] = 0;
        }
        trendMap[periodKey] += amount;
      }

      // Convert to array and sort by period
      const trendData = Object.entries(trendMap)
        .map(([period, amount]) => ({
          period,
          amount: Math.round(amount * 100), // Convert to cents for consistency with revenue chart
        }))
        .sort((a, b) => a.period.localeCompare(b.period));

      return c.json(
        {
          message: "Payout trend data retrieved successfully",
          payload: trendData,
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }

      logger.error("Error in getPayrollPayoutTrendHandler", {
        module: "payroll",
        action: "handler:getPayrollPayoutTrendHandler",
        organizerId: c.req.valid("param").organizerId,
        error: error,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
