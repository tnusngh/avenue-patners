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
import { OrganizerPlatformBalanceService } from "@/db/services/organizer-platform-balance.service";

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
        totalPayrollAmount: payments.reduce((sum, p) => sum + p.amount, 0),
      });

      // Generate a unique batch ID for this payment run
      const batchId = PayrollService.generateBatchId();

      // Get all payroll employees to validate
      const employees = await PayrollService.getPayrollEmployees(organizerId);
      const employeeMap = new Map(employees.map((emp) => [emp.id, emp]));

      // Validate all payments first
      const validationResults = [];
      let totalAmount = 0;
      let totalWithFees = 0;
      const STRIPE_DEBIT_FEE_PERCENTAGE = 0.015; // 1.5% Stripe fee for account debits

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
        const stripeFee = Math.ceil(payment.amount * STRIPE_DEBIT_FEE_PERCENTAGE);

        validationResults.push({
          memberId: payment.memberId,
          status: "validated",
          employee: {
            name: `${employee.firstName || ""} ${employee.lastName || ""}`.trim(),
            email: employee.email,
            stripeAccountId: employee.stripeAccountId,
          },
          amount: payment.amount,
          stripeFee, // Include fee in validation
          totalWithFee: payment.amount + stripeFee,
        });

        totalAmount += payment.amount;
        totalWithFees += payment.amount + stripeFee;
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

      // Get organizer and verify
      const organizer = await OrganizerService.getById(organizerId);
      if (!organizer?.stripeAccountId) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Organizer does not have a Stripe account set up",
            errors: { stripeAccount: "Organizer must complete Stripe onboarding first" },
          }),
        });
      }

      // Validate individual payment amounts don't exceed Stripe limit
      const MAX_SINGLE_PAYMENT = 10000000; // $100,000 in cents
      const paymentsExceedingLimit = payments.filter((p) => p.amount > MAX_SINGLE_PAYMENT);
      if (paymentsExceedingLimit.length > 0) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Payment amount exceeds Stripe limit",
            errors: {
              amount: `Individual payments cannot exceed $100,000. Found ${paymentsExceedingLimit.length} payment(s) exceeding this limit.`,
            },
          }),
        });
      }

      const stripeService = new StripeService();

      // Check BOTH balances: Stripe (primary) and Platform (backup)
      let stripeBalance = 0;
      let platformBalance = 0;

      try {
        // Get Stripe balance
        const balance = await stripeService.getConnectAccountBalance(organizer.stripeAccountId);
        stripeBalance = balance.available.reduce((sum: number, bal: any) => sum + bal.amount, 0);

        // Get platform balance
        platformBalance = await OrganizerPlatformBalanceService.getBalance(organizerId);
      } catch (error: any) {
        logger.error("Failed to retrieve balances", {
          module: "payroll",
          action: "handler:processBulkPaymentsHandler",
          organizerId,
          errorCode: error?.code,
          error: error,
        });

        throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
          res: c.json({
            message: "Failed to verify balances",
            errors: { balance: "Unable to retrieve account balances" },
          }),
        });
      }

      // Calculate total available funds
      const totalAvailableFunds = stripeBalance + platformBalance;
      const estimatedTotalStripeFees = totalWithFees - totalAmount;

      // Verify sufficient combined balance (including Stripe fees)
      if (totalAvailableFunds < totalWithFees) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Insufficient funds for payroll (including Stripe fees)",
            errors: {
              balance:
                "You don't have enough funds to cover payroll and Stripe processing fees. Please add funds to continue.",
              payrollAmount: totalAmount,
              estimatedStripeFees: estimatedTotalStripeFees,
              totalRequired: totalWithFees,
              stripeBalance,
              platformBalance,
              totalAvailable: totalAvailableFunds,
              shortfall: totalWithFees - totalAvailableFunds,
            },
          }),
        });
      }

      logger.info(`Balances verified for payroll processing`, {
        module: "payroll",
        action: "handler:processBulkPaymentsHandler:balanceVerified",
        organizerId,
        stripeBalance,
        platformBalance,
        totalAvailableFunds,
        payrollAmount: totalAmount,
        estimatedStripeFees: estimatedTotalStripeFees,
        totalRequired: totalWithFees,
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

            // Step 2: Process payment with fee-optimization priority
            // Try methods in order: Direct Transfer (0% fee) → Platform (0% fee) → Charges (1.5% fee)
            let transfer;
            let usedStripeBalance = false;
            let usedPlatformBalance = false;
            let platformAmountUsed = 0;
            let stripeFee = 0;
            let totalCharged = payment.amount;

            // PRIORITY 1: Try DIRECT TRANSFER from Stripe account (per Stripe support - 0% fee)
            try {
              const transferResult = await stripeService.processPayrollWithDirectTransfer({
                amount: payment.amount,
                currency: (employee.currency || "USD").toLowerCase(),
                organizerAccountId: organizer.stripeAccountId,
                employeeAccountId: employee.stripeAccountId || "",
                description:
                  payment.description ||
                  `Payroll payment for ${employee.firstName} ${employee.lastName}`,
                batchId,
                metadata: {
                  organizerId,
                  memberId: validPayment.memberId,
                  batchId,
                  transactionId: transaction.id,
                  paymentSource: "stripe_direct_transfer",
                },
              });

              transfer = transferResult.transfer;
              stripeFee = 0; // Direct transfer has NO fees!
              totalCharged = payment.amount;
              usedStripeBalance = true;

              logger.info("Payment processed via direct Stripe transfer (fee-free)", {
                module: "payroll",
                action: "handler:processBulkPaymentsHandler:directTransfer",
                organizerId,
                memberId: validPayment.memberId,
                amount: payment.amount,
                fees: 0,
              });
            } catch (directTransferError: any) {
              // PRIORITY 2: Direct transfer failed, try platform balance (also fee-free)
              logger.warn("Direct transfer failed, trying platform balance", {
                module: "payroll",
                action: "handler:processBulkPaymentsHandler:directTransferFallback",
                errorCode: directTransferError?.code,
                errorMessage: directTransferError?.message,
              });

              const hasSufficientPlatformBalance =
                await OrganizerPlatformBalanceService.hasSufficientBalance(
                  organizerId,
                  payment.amount,
                );

              if (hasSufficientPlatformBalance) {
                // Use platform balance (also NO FEES!)
                transfer = await stripeService.createPayrollTransfer({
                  amount: payment.amount,
                  currency: (employee.currency || "USD").toLowerCase(),
                  destinationAccountId: employee.stripeAccountId || "",
                  description:
                    payment.description ||
                    `Payroll payment for ${employee.firstName} ${employee.lastName}`,
                  batchId,
                  metadata: {
                    organizerId,
                    memberId: validPayment.memberId,
                    batchId,
                    transactionId: transaction.id,
                    paymentSource: "platform_balance",
                  },
                });

                usedPlatformBalance = true;
                platformAmountUsed = payment.amount;
                stripeFee = 0;

                logger.info("Payment processed via platform balance (fee-free)", {
                  module: "payroll",
                  action: "handler:processBulkPaymentsHandler:platformBalance",
                  organizerId,
                  memberId: validPayment.memberId,
                  amount: payment.amount,
                  fees: 0,
                });
              } else {
                // PRIORITY 3: Last resort - use charges.create (has 1.5% fee)
                logger.warn("Using charges.create as last resort (has fees)", {
                  module: "payroll",
                  action: "handler:processBulkPaymentsHandler:chargesFallback",
                });

                throw new Error("Insufficient funds in both Stripe account and platform balance");
              }
            }

            // Step 3: Update transaction status to SUCCESS
            const processedAt = new Date();
            await PayrollService.updatePayrollTransaction(transaction.id, {
              status: PayrollTransactionStatus.SUCCESS,
              stripeTransferId: transfer.id,
              stripeCharges: [], // No charges for internal transfers
              processedAt,
            });

            // Step 4: Update member's lastPayoutDate and increment totalPayoutPaidAmount
            await Promise.all([
              PayrollService.updatePayrollEmployee(organizerId, validPayment.memberId, {
                lastPayoutDate: processedAt,
              }),
              PayrollService.incrementTotalPayoutPaidAmount(
                organizerId,
                validPayment.memberId,
                payment.amount,
              ),
            ]);

            // If platform balance was used, deduct the amount (separate from Promise.all due to different return type)
            if (usedPlatformBalance && platformAmountUsed > 0) {
              await OrganizerPlatformBalanceService.deductFunds(
                organizerId,
                platformAmountUsed,
                `Payroll to ${employee.firstName} ${employee.lastName}`,
              );
            }

            results.push({
              memberId: validPayment.memberId,
              status: "success",
              transactionId: transaction.id,
              stripeTransferId: transfer.id,
              amount: payment.amount,
              stripeFee,
              totalCharged,
              paymentSource: usedStripeBalance ? "stripe_account" : "platform_balance",
              employee: validPayment.employee,
            });

            logger.info(`Successfully processed payroll payment`, {
              module: "payroll",
              action: "handler:processBulkPaymentsHandler:payment",
              organizerId,
              memberId: validPayment.memberId,
              amount: payment.amount,
              transactionId: transaction.id,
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
                  stripeCharges: [], // No charges for internal transfers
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

      // Calculate total fees charged
      const totalFeesCharged = processedResults.reduce((sum, r) => sum + (r.stripeFee || 0), 0);
      const totalAmountCharged = processedResults.reduce(
        (sum, r) => sum + (r.totalCharged || r.amount || 0),
        0,
      );

      return c.json(
        {
          message: `Successfully processed ${processedResults.length} payroll payments`,
          payload: {
            batchId,
            results: processedResults,
            summary: {
              totalPayments: processedResults.length,
              totalPayrollAmount: totalAmount,
              totalStripeFees: totalFeesCharged,
              totalCharged: totalAmountCharged,
            },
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
