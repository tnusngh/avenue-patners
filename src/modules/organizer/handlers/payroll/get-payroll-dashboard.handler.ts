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

// Route parameter schema
const organizerIdParamSchema = z.object({
  organizerId: z.string().uuid("Invalid organizer ID format"),
});

// Query parameter schema for date filtering
const getDashboardQuerySchema = z.object({
  fromDate: z
    .string()
    .regex(REGEX_PATTERNS.MM_DD_YYYY_DATE, "fromDate must be in MM-DD-YYYY format")
    .optional()
    .transform((val) => {
      if (!val) return undefined;
      const [month, day, year] = val.split("-");
      return new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
    }),
  toDate: z
    .string()
    .regex(REGEX_PATTERNS.MM_DD_YYYY_DATE, "toDate must be in MM-DD-YYYY format")
    .optional()
    .transform((val) => {
      if (!val) return undefined;
      const [month, day, year] = val.split("-");
      return new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
    }),
});

/**
 * Get payroll dashboard statistics for an organizer
 *
 * @route GET /organizer/:organizerId/payroll/dashboard
 * @query fromDate, toDate (optional) - Filter financial data and transactions by date range
 * @access Requires PAYROLL_READ permission
 */
export const getPayrollDashboardHandler = factory.createHandlers(
  requirePermission(PermissionKey.PAYROLL_READ),
  customZValidator("param", organizerIdParamSchema),
  customZValidator("query", getDashboardQuerySchema),
  async (c) => {
    try {
      const { organizerId } = c.req.valid("param");
      const { fromDate, toDate } = c.req.valid("query");

      const organizer = await OrganizerService.getById(organizerId, { serialize: true });
      const dashboardStats = await PayrollService.getPayrollDashboardStats(organizerId, {
        fromDate,
        toDate,
      });

      // Transform recent transactions for frontend (now all in payroll_transactions)
      const recentTransactions = dashboardStats.recentTransactions.map((transaction) => ({
        id: transaction.id,
        amount: parseFloat(transaction.amount),
        currency: transaction.currency,
        status: transaction.status,
        description: transaction.description,
        paymentPeriod: transaction.paymentPeriod,
        notes: transaction.notes,
        error: transaction.error,
        stripeFailureReason: transaction.stripeFailureReason,
        stripeCharges: transaction.stripeCharges || [],
        member: {
          id: (transaction as any).member?.id,
          name:
            (transaction as any).member?.name ||
            (transaction.description === "Wallet Top-up" ? "Wallet Top-up" : null),
          email: (transaction as any).member?.email,
        },
        createdAt: transaction.createdAt,
        processedAt: transaction.processedAt,
      }));

      const payload = {
        overview: {
          totalEmployees: dashboardStats.totalEmployees,
          verifiedEmployees: dashboardStats.verifiedEmployees,
          pendingVerifications: dashboardStats.pendingVerifications,
          verificationRate:
            dashboardStats.totalEmployees > 0
              ? Math.round((dashboardStats.verifiedEmployees / dashboardStats.totalEmployees) * 100)
              : 0,
        },
        financials: {
          totalPaidThisMonth: dashboardStats.totalPaidThisMonth,
          totalPaidThisYear: dashboardStats.totalPaidThisYear,
          currency: organizer?.currency || "USD",
        },
        recentActivity: {
          transactions: recentTransactions,
          count: recentTransactions.length,
        },
        alerts: {
          pendingVerifications:
            dashboardStats.pendingVerifications > 0
              ? {
                  count: dashboardStats.pendingVerifications,
                  message: `${dashboardStats.pendingVerifications} employee${dashboardStats.pendingVerifications > 1 ? "s" : ""} need${dashboardStats.pendingVerifications === 1 ? "s" : ""} Stripe verification`,
                }
              : null,
        },
      };

      return c.json(
        {
          message: "Payroll dashboard retrieved successfully",
          payload,
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }

      logger.error("Error in getPayrollDashboardHandler", {
        module: "payroll",
        action: "handler:getPayrollDashboardHandler",
        organizerId: c.req.valid("param").organizerId,
        error: error,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
