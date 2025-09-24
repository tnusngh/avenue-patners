import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares/validate-request.middleware";
import { organizerIdParamSchema, processBulkPaymentsSchema } from "../../payroll.schema";
import { PayrollService } from "@/db/services/payroll.service";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { requirePermission } from "@/middlewares/enforce-permission.middleware";
import { PermissionKey } from "@/constants/permissions";
import { PayrollTransactionStatus } from "@/db/schema";
import StripeService from "@/lib/stripe";
import { db } from "@/db/connection";

/**
 * Process bulk payroll payments for multiple employees
 *
 * @route POST /organizer/:organizerId/payroll/process-payments
 * @access Requires PAYROLL_PROCESS permission
 */
export const processBulkPaymentsHandler = factory.createHandlers(
  requirePermission(PermissionKey.PAYROLL_PROCESS),
  customZValidator("param", organizerIdParamSchema),
  customZValidator("json", processBulkPaymentsSchema),
  async (c) => {
    try {
      const { organizerId } = c.req.valid("param");
      const { payments, metadata } = c.req.valid("json");

      logger.info(`Starting bulk payroll processing for ${payments.length} employees`, {
        module: "payroll",
        action: "handler:processBulkPaymentsHandler",
        organizerId,
        paymentCount: payments.length,
        totalAmount: payments.reduce((sum, p) => sum + p.amount, 0),
      });

      // Generate a unique batch ID for this payment run
      const batchId = PayrollService.generateBatchId();

      // Get all payroll employees to validate
      const employees = await PayrollService.getPayrollEmployees(organizerId);
      const employeeMap = new Map(employees.map((emp) => [emp.id, emp]));

      // Validate all payments first
      const validationResults = [];
      let totalAmount = 0;

      for (const payment of payments) {
        const employee = employeeMap.get(payment.memberId);

        if (!employee) {
          validationResults.push({
            memberId: payment.memberId,
            status: "failed",
            error: "Employee not found in payroll system",
          });
          continue;
        }

        if (!employee.isStripeOnboarded) {
          validationResults.push({
            memberId: payment.memberId,
            status: "pending_verification",
            error: "Employee Stripe account not verified",
            employee: {
              name: employee.name,
              email: employee.email,
            },
          });
          continue;
        }

        if (!employee.isActive) {
          validationResults.push({
            memberId: payment.memberId,
            status: "failed",
            error: "Employee is not active",
          });
          continue;
        }

        const stats = employee.stats || {};
        if (!stats.isPayrollEnabled) {
          validationResults.push({
            memberId: payment.memberId,
            status: "failed",
            error: "Payroll not enabled for this employee",
          });
          continue;
        }

        // Validation passed
        validationResults.push({
          memberId: payment.memberId,
          status: "validated",
          employee: {
            name: employee.name,
            email: employee.email,
            stripeAccountId: employee.stripeAccountId,
          },
          amount: payment.amount,
        });

        totalAmount += payment.amount;
      }

      // Check if any payments can be processed
      const validPayments = validationResults.filter((r) => r.status === "validated");

      if (validPayments.length === 0) {
        return c.json(
          {
            message: "No payments could be processed",
            payload: {
              batchId,
              results: validationResults,
              summary: {
                totalRequested: payments.length,
                validated: 0,
                processed: 0,
                failed: validationResults.length,
                pendingVerification: validationResults.filter(
                  (r) => r.status === "pending_verification",
                ).length,
                totalAmount: 0,
              },
            },
          },
          StatusCodes.HTTP_400_BAD_REQUEST,
        );
      }

      // Get organizer's Stripe account and verify balance
      const { organizersTable } = await import("@/db/schema");
      const { eq } = await import("drizzle-orm");

      const organizer = await db
        .select()
        .from(organizersTable)
        .where(eq(organizersTable.id, organizerId))
        .limit(1);

      if (!organizer[0]?.stripeAccountId) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Organizer does not have a Stripe account set up",
            errors: { stripeAccount: "Organizer must complete Stripe onboarding first" },
          }),
        });
      }

      // Check organizer's Stripe balance
      let organizerBalance = 0;
      try {
        const stripeService = new StripeService();
        const balance = await stripeService.getConnectAccountBalance(organizer[0].stripeAccountId);
        // Sum up available balance across all currencies
        organizerBalance =
          balance.available.reduce((sum: number, bal: any) => sum + bal.amount, 0) / 100; // Convert from cents
      } catch (balanceError) {
        logger.error("Failed to retrieve organizer balance", {
          module: "payroll",
          action: "handler:processBulkPaymentsHandler:balanceCheck",
          organizerId,
          stripeAccountId: organizer[0].stripeAccountId,
          error: balanceError,
        });
        throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
          res: c.json({
            message: "Failed to verify organizer balance",
            errors: { balance: "Unable to check available funds" },
          }),
        });
      }

      // Verify sufficient balance
      if (organizerBalance < totalAmount) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Insufficient balance for payroll processing",
            errors: {
              balance: "Insufficient funds",
              required: totalAmount,
              available: organizerBalance,
              shortfall: totalAmount - organizerBalance,
            },
          }),
        });
      }

      logger.info(`Organizer balance verified for payroll processing`, {
        module: "payroll",
        action: "handler:processBulkPaymentsHandler:balanceVerified",
        organizerId,
        stripeAccountId: organizer[0].stripeAccountId,
        availableBalance: organizerBalance,
        requiredAmount: totalAmount,
        remainingBalance: organizerBalance - totalAmount,
      });

      // Process payments using database transaction for atomicity
      const processedResults = await db.transaction(async (tx) => {
        const stripeService = new StripeService();
        const results = [];

        for (const validPayment of validPayments) {
          const payment = payments.find((p) => p.memberId === validPayment.memberId);
          const employee = employeeMap.get(validPayment.memberId);

          if (!payment || !employee) {
            results.push({
              memberId: validPayment.memberId,
              status: "failed",
              error: "Payment or employee data not found",
              employee: validPayment.employee,
            });
            continue;
          }

          try {
            // Create payroll transaction record first (pending status)
            const transaction = await PayrollService.createPayrollTransaction({
              organizerId,
              memberId: validPayment.memberId,
              amount: payment.amount.toString(),
              currency: employee.currency || "USD",
              status: PayrollTransactionStatus.PENDING,
              description:
                payment.description ||
                `Payroll payment - ${metadata?.paymentPeriod || new Date().toLocaleDateString()}`,
              paymentBatch: batchId,
              stripeTransferId: null,
              metadata: {
                paymentPeriod: metadata?.paymentPeriod,
                notes: metadata?.notes,
                batchId,
              },
            });

            // Process real Stripe transfer
            const transfer = await stripeService.createTransfer({
              amount: Math.round(payment.amount * 100), // Convert to cents
              currency: (employee.currency || "USD").toLowerCase(),
              destination: employee.stripeAccountId || "",
              description: transaction.description || "Payroll payment",
              metadata: {
                organizerId,
                memberId: validPayment.memberId,
                transactionId: transaction.id,
                batchId,
              },
            });

            // Update transaction with success status and Stripe transfer ID
            const updatedTransaction = await PayrollService.updatePayrollTransaction(
              transaction.id,
              {
                status: PayrollTransactionStatus.SUCCESS,
                stripeTransferId: transfer.id,
                processedAt: new Date(),
              },
            );

            // Update member stats
            const currentStats = (employee.stats || {}) as any;
            const newTotalPaid = (currentStats.totalPayoutPaidAmount || 0) + payment.amount;

            await PayrollService.enablePayrollForMember(organizerId, validPayment.memberId); // This will update the member

            // TODO: Update member stats with new totals
            // await updateMemberStats(validPayment.memberId, {
            //   totalPayoutPaidAmount: newTotalPaid,
            //   lastPayrollAmount: payment.amount,
            //   lastPayrollDate: new Date(),
            // });

            results.push({
              memberId: validPayment.memberId,
              status: "success",
              transactionId: updatedTransaction.id,
              stripeTransferId: transfer.id,
              amount: payment.amount,
              employee: validPayment.employee,
            });

            logger.info(`Successfully processed payroll payment`, {
              module: "payroll",
              action: "handler:processBulkPaymentsHandler:payment",
              organizerId,
              memberId: validPayment.memberId,
              amount: payment.amount,
              stripeTransferId: transfer.id,
            });
          } catch (error) {
            // Update transaction status to failed (if transaction was created)
            const failedTransaction = results.find((r) => r.transactionId);
            if (failedTransaction?.transactionId) {
              try {
                await PayrollService.updatePayrollTransaction(failedTransaction.transactionId, {
                  status: PayrollTransactionStatus.FAILED,
                  metadata: {
                    ...metadata,
                    error: error instanceof Error ? error.message : "Unknown error",
                  },
                });
              } catch (updateError) {
                logger.error("Failed to update transaction status after error", {
                  module: "payroll",
                  action: "handler:processBulkPaymentsHandler:updateError",
                  error: updateError,
                });
              }
            }

            results.push({
              memberId: validPayment.memberId,
              status: "failed",
              error: error instanceof Error ? error.message : "Unknown error",
              employee: validPayment.employee,
            });

            logger.error(`Failed to process payroll payment`, {
              module: "payroll",
              action: "handler:processBulkPaymentsHandler:paymentError",
              organizerId,
              memberId: validPayment.memberId,
              error: error,
            });
          }
        }

        return results;
      });

      // Combine validation and processing results
      const allResults = [
        ...validationResults.filter((r) => r.status !== "validated"),
        ...processedResults,
      ];

      const summary = {
        totalRequested: payments.length,
        validated: validPayments.length,
        processed: processedResults.filter((r) => r.status === "success").length,
        failed: allResults.filter((r) => r.status === "failed").length,
        pendingVerification: allResults.filter((r) => r.status === "pending_verification").length,
        totalAmount: processedResults
          .filter((r) => r.status === "success")
          .reduce((sum, r) => sum + (r.amount || 0), 0),
      };

      logger.info(`Completed bulk payroll processing`, {
        module: "payroll",
        action: "handler:processBulkPaymentsHandler:complete",
        organizerId,
        batchId,
        summary,
      });

      return c.json(
        {
          message: `Processed ${summary.processed} of ${summary.totalRequested} payroll payments`,
          payload: {
            batchId,
            results: allResults,
            summary,
          },
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }

      logger.error("Error in processBulkPaymentsHandler", {
        module: "payroll",
        action: "handler:processBulkPaymentsHandler",
        organizerId: c.req.valid("param").organizerId,
        error: error,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error during payroll processing" }),
      });
    }
  },
);
