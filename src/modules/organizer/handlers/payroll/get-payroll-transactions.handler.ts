import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares/validate-request.middleware";
import { organizerIdParamSchema, getPayrollTransactionsSchema } from "../../payroll.schema";
import { PayrollService } from "@/db/services/payroll.service";
import { OrganizerService } from "@/db/services/organizer.service";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { requirePermission } from "@/middlewares/enforce-permission.middleware";
import { PermissionKey } from "@/constants/permissions";
import { PayrollTransactionStatus } from "@/db/schema/organizer/payroll_transactions.db";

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
      const transactions = await PayrollService.getPayrollTransactions(organizerId, {
        memberId: filters.memberId,
        status: filters.status as any, // Type assertion for enum compatibility
        limit: filters.limit,
        offset: filters.offset,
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

        // Employee information
        employee: {
          id: (transaction as any).member?.id,
          name: (transaction as any).member?.name,
          email: (transaction as any).member?.email,
        },

        // Metadata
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

      logger.info(`Retrieved ${transformedTransactions.length} payroll transactions`, {
        module: "payroll",
        action: "handler:getPayrollTransactionsHandler",
        organizerId,
        count: transformedTransactions.length,
        filters,
      });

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
