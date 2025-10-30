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
import { PayrollTransactionStatus } from "@/db/schema/organizer/payroll_transactions.db";
import { REGEX_PATTERNS } from "@/constants/regex-patterns";

// Schema for payroll transaction filters
const getPayrollTransactionsSchema = z.object({
  status: z.nativeEnum(PayrollTransactionStatus).optional(),
  memberId: z.string().uuid("Invalid member ID format").optional(),
  limit: z.coerce.number().min(1).max(100).default(50).optional(),
  offset: z.coerce.number().min(0).default(0).optional(),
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

// Route parameter schema
const organizerIdParamSchema = z.object({
  organizerId: z.string().uuid("Invalid organizer ID format"),
});

/**
 * Get payroll transactions with filtering and pagination
 *
 * @route GET /organizer/:organizerId/payroll/transactions
 * @access Requires PAYROLL_REPORTS permission
 */
export const getPayrollTransactionsHandler = factory.createHandlers(
  requirePermission(PermissionKey.PAYROLL_REPORTS),
  customZValidator("param", organizerIdParamSchema),
  customZValidator("query", getPayrollTransactionsSchema),
  async (c) => {
    try {
      const { organizerId } = c.req.valid("param");
      const filters = c.req.valid("query");

      const organizer = await OrganizerService.getById(organizerId, { serialize: true });
      // Get transactions with filters
      const transactions = await PayrollService.getAllPayrollTransactions(organizerId, {
        status: filters.status,
        memberId: filters.memberId,
        limit: filters.limit,
        offset: filters.offset,
        fromDate: filters.fromDate,
        toDate: filters.toDate,
      });

      // Transform transactions for frontend
      const transformedTransactions = transactions.map((transaction) => ({
        id: transaction.id,
        amount: parseFloat(transaction.amount),
        currency: transaction.currency,
        status: transaction.status,
        description: transaction.description,
        paymentBatch: transaction.paymentBatch,
        stripeTransferId: transaction.stripeTransferId,

        // Individual fields (previously in metadata)
        paymentPeriod: transaction.paymentPeriod,
        notes: transaction.notes,
        error: transaction.error,
        stripeFailureReason: transaction.stripeFailureReason,
        stripeCharges: transaction.stripeCharges || [],

        // Employee information -> If member id is null, it will be considered as a wallet top-up
        employee:
          transaction.member && transaction.member.id
            ? {
                id: transaction.member.id,
                name: `${transaction.member.firstName ?? ""} ${transaction.member.lastName ?? ""}`.trim(),
                email: transaction.member.email ?? "",
              }
            : {
                name: "Wallet Top-up",
                email: "",
              },

        // Legacy metadata (for truly dynamic data)
        metadata: transaction.metadata || {},

        // Timestamps
        createdAt: transaction.createdAt,
        processedAt: transaction.processedAt,
        updatedAt: transaction.updatedAt,
      }));

      // Calculate summary statistics
      const totalAmount = transformedTransactions.reduce(
        (sum, t) => (t.status === PayrollTransactionStatus.SUCCESS ? sum + t.amount : sum),
        0,
      );

      const statusCounts = transformedTransactions.reduce(
        (counts, t) => {
          counts[t.status] = (counts[t.status] || 0) + 1;
          return counts;
        },
        {} as Record<string, number>,
      );

      return c.json(
        {
          message: "Payroll transactions retrieved successfully",
          payload: {
            transactions: transformedTransactions,
            pagination: {
              offset: filters.offset || 0,
              limit: filters.limit || 50,
              total: transformedTransactions.length,
              hasMore: transformedTransactions.length === (filters.limit || 50),
            },
            summary: {
              totalTransactions: transformedTransactions.length,
              totalAmount,
              currency: organizer?.currency || "USD",
              statusBreakdown: statusCounts,
            },
            filters: {
              applied: filters,
              available: {
                statuses: ["pending", "success", "failed", "cancelled"],
                employees: "Use /payroll/employees endpoint to get available employee IDs",
              },
            },
          },
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }

      logger.error("Error in getPayrollTransactionsHandler", {
        module: "payroll",
        action: "handler:getPayrollTransactionsHandler",
        organizerId: c.req.valid("param").organizerId,
        error: error,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
