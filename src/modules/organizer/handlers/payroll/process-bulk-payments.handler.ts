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
import { PayrollTransactionStatus } from "@/db/schema";
import StripeService from "@/lib/stripe";
import { db } from "@/db/connection";

// Schema for bulk payment processing
const processBulkPaymentsSchema = z.object({
  payments: z
    .array(
      z.object({
        memberId: z
          .string({ required_error: "Member ID is required" })
          .uuid("Invalid member ID format"),
        amount: z
          .number({ required_error: "Amount is required" })
          .positive("Amount must be positive")
          .max(100000, "Amount cannot exceed $100,000"),
        description: z.string().max(500, "Description too long").optional(),
      }),
    )
    .min(1, "At least one payment is required")
    .max(50, "Cannot process more than 50 payments at once"),
  metadata: z
    .object({
      paymentPeriod: z.string().max(100).optional(),
      notes: z.string().max(500).optional(),
    })
    .optional(),
});

// Route parameter schema
const organizerIdParamSchema = z.object({
  organizerId: z.string().uuid("Invalid organizer ID format"),
});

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
              name: `${employee.firstName || ""} ${employee.lastName || ""}`.trim(),
              email: employee.email,
            },
          });
          continue;
        }

        if (!employee.isActive || !employee.isPayrollEnabled) {
          validationResults.push({
            memberId: payment.memberId,
            status: "failed",
            error: "Employee is not active",
          });
          continue;
        }

        // Validation passed
        validationResults.push({
          memberId: payment.memberId,
          status: "validated",
          employee: {
            name: `${employee.firstName || ""} ${employee.lastName || ""}`.trim(),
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
      const organizer = await OrganizerService.getById(organizerId);
      if (!organizer?.stripeAccountId) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Organizer does not have a Stripe account set up",
            errors: { stripeAccount: "Organizer must complete Stripe onboarding first" },
          }),
        });
      }

      // Check organizer's Stripe balance
      let organizerBalance = 0;

      const stripeService = new StripeService();
      let balance;

      try {
        balance = await stripeService.getConnectAccountBalance(organizer.stripeAccountId);
      } catch (stripeError: any) {
        logger.error("Failed to retrieve organizer Stripe account balance", {
          module: "payroll",
          action: "handler:processBulkPaymentsHandler",
          organizerId,
          stripeAccountId: organizer.stripeAccountId,
          errorCode: stripeError?.code,
          error: stripeError,
        });

        if (stripeError?.code === "account_invalid") {
          throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
            res: c.json({
              message: "Organizer's Stripe account is invalid or incomplete",
              errors: {
                stripeAccount:
                  "The Stripe account linked to this organizer is invalid. Please complete Stripe onboarding or contact support.",
              },
            }),
          });
        }

        throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
          res: c.json({
            message: "Failed to verify organizer balance",
            errors: { stripe: "Unable to retrieve account balance from Stripe" },
          }),
        });
      }

      // Sum up available balance across all currencies
      organizerBalance = balance.available.reduce((sum: number, bal: any) => sum + bal.amount, 0);

      // Verify sufficient balance
      if (organizerBalance < totalAmount) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Insufficient Available balance for payroll processing",
            errors: {
              balance: "Insufficient Available funds",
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
        stripeAccountId: organizer.stripeAccountId,
        availableBalance: organizerBalance,
        requiredAmount: totalAmount,
        remainingBalance: organizerBalance - totalAmount,
      });

      // Process payments using database transaction for atomicity
      const processedResults = await db.transaction(async () => {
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

          let transactionId = null;
          let chargeId = null;

          try {
            // Step 1: Create payroll transaction record (PENDING status)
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
              paymentPeriod: metadata?.paymentPeriod,
              notes: metadata?.notes,
              metadata: {}, // Keep empty for now, will be used for truly dynamic data
            });

            transactionId = transaction.id;

            // Step 2: Create charge from organizer's payment method to platform

            const charge = await stripeService.createCharge({
              amount: payment.amount,
              currency: (employee.currency || "USD").toLowerCase(),
              source: organizer.stripeAccountId,
              description:
                payment.description ||
                `Payroll payment for ${employee.firstName} ${employee.lastName}`,
              batchId,
              metadata: {
                organizerId,
                memberId: validPayment.memberId,
                batchId,
                transactionId: transaction.id,
              },
            });

            chargeId = charge.id;

            // Step 3: Create transfer from platform to employee's connected account
            const transfer = await stripeService.createTransfer({
              amount: payment.amount,
              currency: (employee.currency || "USD").toLowerCase(),
              destination: employee.stripeAccountId || "",
              description: payment.description || "Payroll payment",
              batchId,
              metadata: {
                organizerId,
                memberId: validPayment.memberId,
                batchId,
                transactionId: transaction.id,
                chargeId: charge.id,
              },
            });

            // Step 4: Update transaction status to SUCCESS
            const processedAt = new Date();
            await PayrollService.updatePayrollTransaction(transaction.id, {
              status: PayrollTransactionStatus.SUCCESS,
              stripeTransferId: transfer.id,
              stripeCharges: [charge.id], // Store the charge ID in the array
              processedAt,
            });

            // Step 5: Update member's lastPayoutDate
            await PayrollService.updatePayrollEmployee(organizerId, validPayment.memberId, {
              lastPayoutDate: processedAt,
            });

            results.push({
              memberId: validPayment.memberId,
              status: "success",
              transactionId: transaction.id,
              chargeId: charge.id,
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
              transactionId: transaction.id,
              chargeId: charge.id,
              stripeTransferId: transfer.id,
            });
          } catch (error) {
            // Step 5: Handle failures - update transaction status to FAILED
            if (transactionId) {
              try {
                await PayrollService.updatePayrollTransaction(transactionId, {
                  status: PayrollTransactionStatus.FAILED,
                  error: error instanceof Error ? error.message : "Unknown error",
                  stripeFailureReason: error instanceof Error ? error.message : "Unknown error",
                  stripeCharges: chargeId ? [chargeId] : [],
                  metadata: {}, // Keep empty for now, will be used for truly dynamic data
                });
              } catch (updateError) {
                logger.error("Failed to update transaction status after error", {
                  module: "payroll",
                  action: "handler:processBulkPaymentsHandler:updateError",
                  transactionId,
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

      // Handle overall results after transaction
      const failedResults = processedResults.filter((r) => r.status === "failed");
      const successResults = processedResults.filter((r) => r.status === "success");

      logger.info(`Completed bulk payroll processing`, {
        module: "payroll",
        action: "handler:processBulkPaymentsHandler:complete",
        organizerId,
        batchId,
        totalProcessed: processedResults.length,
        successCount: successResults.length,
        failedCount: failedResults.length,
      });

      // Return appropriate status based on results
      if (failedResults.length === processedResults.length) {
        return c.json(
          {
            message: "All payroll payments failed to process",
            payload: {
              batchId,
              results: processedResults,
              errors: failedResults.map((r) => ({
                memberId: r.memberId,
                error: r.error,
              })),
            },
          },
          StatusCodes.HTTP_400_BAD_REQUEST,
        );
      }

      if (failedResults.length > 0) {
        return c.json(
          {
            message: `Processed ${successResults.length} of ${payments.length} payroll payments. ${failedResults.length} failed.`,
            payload: {
              batchId,
              results: processedResults,
              warnings: failedResults.map((r) => ({
                memberId: r.memberId,
                error: r.error,
              })),
            },
          },
          StatusCodes.HTTP_207_MULTI_STATUS,
        );
      }

      return c.json(
        {
          message: `Successfully processed ${processedResults.length} payroll payments`,
          payload: {
            batchId,
            results: processedResults,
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
