import StripeService from "@/lib/stripe";
import { EventTicketIntentService } from "@/db/services/event-ticket-intent.service";
import { EventTicketIntentStatus } from "@/db/schema/payments/event_ticket_intent.db";
import { EventTicketTransactionRefundService } from "@/db/services/event-ticket-transaction-refund.service";
import {
  EventTicketTransactionRefundStatus,
  TicketTransactionPaymentMethod,
  type DBTransaction,
} from "@/db/schema";
import { EventService } from "@/db/services/event.service";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";
import { OrganizerService } from "@/db/services/organizer.service";
import { TrackingLinksService } from "@/db/services/tracking-link.service";

import {
  generateManualRefundTemplate,
  generateAutomaticRefundTemplate,
  type RefundEmailData,
} from "@/constants/mail-templates";
import { Mailer } from "@/lib/mailer";
import { format } from "date-fns";
import { getCurrencySignFromCode } from "@/lib/helpers";
import logger from "@/lib/logger";
import { db } from "@/db/connection";
import { formatInTimeZone } from "date-fns-tz";

export interface RefundOptions {
  reason?: string;
  metadata?: Record<string, string>;
  tx?: any; // Database transaction
}

/**
 * Issues a refund for a transaction and updates the database
 * Can be used for both automatic refunds (failed transactions) and manual refunds
 * Works with both cash transactions (database-only) and Stripe transactions
 */
export async function triggerRefund(
  transactionId: string,
  options: {
    amount?: number; // If not provided, refunds full amount
    reason: string;
    refundApplicationFee?: boolean; // Default: false
    metadata?: Record<string, string>;
  },
): Promise<{ success: boolean; refundId?: string; error?: string }> {
  try {
    // Get the transaction from database
    const transaction = await EventTicketTransactionService.getById(transactionId, {
      withIntent: true,
      serialize: false,
    });

    if (!transaction) {
      logger.error("Transaction not found", {
        module: "ticket",
        action: "triggerRefund",
        transactionId,
      });
      return { success: false, error: "Transaction not found" };
    }

    // Check if this is a cash transaction
    const isCashTransaction = transaction.paymentMethod === TicketTransactionPaymentMethod.CASH;

    // Determine refund amount
    const refundAmount = options.amount ?? transaction.transactionAmount;

    // Validate refund amount
    if (refundAmount <= 0) {
      logger.error("Invalid refund amount", {
        module: "ticket",
        action: "triggerRefund",
        transactionId,
        refundAmount,
      });
      return { success: false, error: "Refund amount must be greater than 0" };
    }

    // Check if transaction is already fully refunded
    const currentRefundAmount = transaction.refundAmount || 0;
    const maxRefundableAmount = transaction.transactionAmount - currentRefundAmount;

    if (refundAmount > maxRefundableAmount) {
      logger.error("Refund amount exceeds maximum refundable amount", {
        module: "ticket",
        action: "triggerRefund",
        transactionId,
        refundAmount,
        maxRefundableAmount,
        currentRefundAmount,
      });
      return {
        success: false,
        error: `Cannot refund more than ${maxRefundableAmount}. Already refunded: ${currentRefundAmount}`,
      };
    }

    // Check if transaction is already fully refunded
    if (currentRefundAmount >= transaction.transactionAmount) {
      logger.error("Transaction is already fully refunded", {
        module: "ticket",
        action: "triggerRefund",
        transactionId,
        currentRefundAmount,
        transactionAmount: transaction.transactionAmount,
      });
      return { success: false, error: "Transaction is already fully refunded" };
    }

    let stripeRefund: any = null;
    let dbRefundRecord: any = null;

    if (isCashTransaction) {
      // For cash transactions, only update database records
      logger.info("Processing cash transaction refund", {
        module: "ticket",
        action: "triggerRefund",
        transactionId,
        refundAmount,
      });

      await db.transaction(async (tx) => {
        // Create refund record for cash transaction
        if (!transaction.intent?.id) {
          logger.error("Cash transaction missing intent", {
            module: "ticket",
            action: "triggerRefund",
            transactionId,
          });
          throw new Error("Cash transaction is missing intent record");
        }

        dbRefundRecord = await EventTicketTransactionRefundService.create(
          {
            amount: refundAmount,
            transactionId: transactionId,
            intentId: transaction.intent.id,
            reason: options.reason,
            stripeRefundId: "cash_refund", // Use a placeholder for cash transactions
            status: EventTicketTransactionRefundStatus.SUCCEEDED, // Cash refunds are always successful
          },
          { tx },
        );

        // Update stats for cash refunds
        await updateRefundStats(transaction, refundAmount, { tx });
      });
    } else {
      // For Stripe transactions, process through Stripe
      if (!transaction.intent || !transaction.intent.stripeIntentId) {
        logger.error("Stripe intent not found for non-cash transaction", {
          module: "ticket",
          action: "triggerRefund",
          transactionId,
        });
        return { success: false, error: "Stripe intent not found" };
      }

      const stripeService = new StripeService();
      const stripeIntentId = transaction.intent.stripeIntentId;

      // Get the payment intent from Stripe
      const paymentIntent = await stripeService.getPaymentIntent(stripeIntentId);

      if (!paymentIntent) {
        logger.error("Payment intent not found in Stripe", {
          module: "ticket",
          action: "triggerRefund",
          stripeIntentId,
        });
        return { success: false, error: "Payment intent not found" };
      }

      // Check if payment intent is refundable
      if (paymentIntent.status !== "succeeded") {
        logger.warn("Payment intent is not in succeeded status, cannot refund", {
          module: "ticket",
          action: "triggerRefund",
          stripeIntentId,
          status: paymentIntent.status,
        });
        return { success: false, error: "Payment intent is not refundable" };
      }

      const refundApplicationFee = options.refundApplicationFee ?? false; // Default to false

      // Issue refund through Stripe
      stripeRefund = await stripeService.initiateRefund(stripeIntentId, {
        amount: refundAmount,
        refundApplicationFee: refundApplicationFee,
        reason: "requested_by_customer",
      });

      if (
        !stripeRefund ||
        (stripeRefund.status !== "succeeded" && stripeRefund.status !== "pending")
      ) {
        logger.error("Failed to create refund in Stripe", {
          module: "ticket",
          action: "triggerRefund",
          stripeIntentId,
          refundStatus: stripeRefund?.status,
        });
        return { success: false, error: "Failed to create refund" };
      }

      // Update database records for Stripe transaction
      await db.transaction(async (tx) => {
        // Update intent status to refunded
        const intentFromDb = transaction.intent;
        if (intentFromDb) {
          // Only mark as refunded if it's a full refund
          const shouldMarkAsRefunded = refundAmount >= paymentIntent.amount;

          await EventTicketIntentService.update(
            intentFromDb.id,
            {
              status: shouldMarkAsRefunded ? EventTicketIntentStatus.REFUNDED : intentFromDb.status,
              updatedAt: new Date(),
            },
            { tx },
          );

          // Create refund record and capture the returned record
          dbRefundRecord = await EventTicketTransactionRefundService.create(
            {
              amount: stripeRefund.amount,
              transactionId: transactionId,
              intentId: intentFromDb.id,
              reason: options.reason,
              stripeRefundId: stripeRefund.id,
              status:
                stripeRefund.status === "succeeded"
                  ? EventTicketTransactionRefundStatus.SUCCEEDED
                  : EventTicketTransactionRefundStatus.PENDING,
            },
            { tx },
          );

          // Update stats for Stripe refunds
          await updateRefundStats(transaction, stripeRefund.amount, { tx });
        }
      });
    }

    // Send refund email to customer
    try {
      const customerEmail = transaction.customerEmail;
      if (customerEmail) {
        let event = null;
        let organizer = null;

        // Get event data
        if (transaction.eventId) {
          event = await EventService.getById(transaction.eventId);

          // Get organizer data if event is found
          if (event && event.organizerId) {
            organizer = await OrganizerService.getById(event.organizerId);
          }
        }

        if (event) {
          const isManualRefund = options.refundApplicationFee === false; // Manual refunds don't refund app fees

          const refundEmailData: RefundEmailData = {
            customerFirstName: transaction.customerFirstName,
            customerLastName: transaction.customerLastName || undefined,
            customerEmail: customerEmail,
            event: {
              name: event.name || "",
              flyer: event.flyer || "",
              startDate: event?.startDate
                ? formatInTimeZone(event.startDate, event.timezone || "UTC", "MM/dd/yyyy")
                : "",
              endDate: event?.endDate
                ? formatInTimeZone(event.endDate, event.timezone || "UTC", "MM/dd/yyyy")
                : "",
              startTime: event?.startDate
                ? formatInTimeZone(event.startDate, event.timezone || "UTC", "hh:mm a")
                : "",
              endTime: event?.endDate
                ? formatInTimeZone(event.endDate, event.timezone || "UTC", "hh:mm a")
                : "",
              venue: event.venueName ?? "TBA",
            },
            refund: {
              orderId: transaction.transactionNumber?.toString() || "N/A",
              refundId: dbRefundRecord?.id || stripeRefund?.id || "N/A",
              amount: `${getCurrencySignFromCode(transaction.currency || "USD")}${refundAmount / 100}`,
              reason: options.reason,
              date: format(new Date(), "MM/dd/yyyy"),
              originalPurchaseDate: format(transaction.createdAt, "MM/dd/yyyy"),
            },
            organizer: organizer
              ? {
                  name: organizer.name || undefined,
                  phone: organizer.phone || undefined,
                  email: organizer.email || undefined,
                }
              : undefined,
            isManualRefund,
          };

          const emailTemplate = isManualRefund
            ? generateManualRefundTemplate(refundEmailData)
            : generateAutomaticRefundTemplate(refundEmailData);

          const mailer = new Mailer();
          const emailSubject = isManualRefund
            ? `Refund processed for ${event.name}`
            : `Automatic refund processed for ${event.name}`;

          void mailer.sendMail({
            to: customerEmail,
            subject: emailSubject,
            html: emailTemplate.html,
            replyTo: organizer?.email || undefined,
          });

          logger.info("Refund email sent successfully", {
            module: "ticket",
            action: "triggerRefund",
            transactionId,
            customerEmail,
            isManualRefund,
            isCashTransaction,
          });
        }
      }
    } catch (emailError) {
      // Don't fail the refund if email sending fails
      logger.error("Failed to send refund email", {
        module: "ticket",
        action: "triggerRefund",
        transactionId,
        error: emailError,
      });
    }

    const refundId = isCashTransaction ? dbRefundRecord?.id : stripeRefund?.id;

    logger.audit(`Issued refund for transaction: ${transactionId}`, {
      module: "ticket",
      action: "triggerRefund",
      transactionId,
      refundId,
      amount: refundAmount,
      reason: options.reason,
      isCashTransaction,
      metadata: options.metadata,
    });

    return { success: true, refundId };
  } catch (error) {
    logger.error("Error issuing refund", {
      module: "ticket",
      action: "triggerRefund",
      transactionId,
      reason: options.reason,
      error,
    });
    return { success: false, error: error instanceof Error ? error.message : "Unknown error" };
  }
}

/**
 * Convenience function for automatic refunds (failed transactions)
 * Issues full refunds with application fees included
 */
export async function triggerAutomaticRefund(
  transactionId: string,
  reason: string,
  metadata?: Record<string, string>,
): Promise<{ success: boolean; refundId?: string; error?: string }> {
  return triggerRefund(transactionId, {
    reason,
    refundApplicationFee: true, // Always refund application fees for automatic refunds
    metadata,
  });
}

/**
 * Convenience function for webhook error cases where we only have Stripe intent ID
 * This is used when we need to refund before a transaction is created
 */
export async function triggerAutomaticRefundFromStripeIntent(
  stripeIntentId: string,
  reason: string,
  metadata?: Record<string, string>,
): Promise<{ success: boolean; refundId?: string; error?: string }> {
  try {
    const stripeService = new StripeService();

    // Get the payment intent from Stripe
    const paymentIntent = await stripeService.getPaymentIntent(stripeIntentId);

    if (!paymentIntent) {
      logger.error("Payment intent not found in Stripe", {
        module: "ticket",
        action: "triggerAutomaticRefundFromStripeIntent",
        stripeIntentId,
      });
      return { success: false, error: "Payment intent not found" };
    }

    // Check if payment intent is refundable
    if (paymentIntent.status !== "succeeded") {
      logger.warn("Payment intent is not in succeeded status, cannot refund", {
        module: "ticket",
        action: "triggerAutomaticRefundFromStripeIntent",
        stripeIntentId,
        status: paymentIntent.status,
      });
      return { success: false, error: "Payment intent is not refundable" };
    }

    // Issue refund through Stripe
    const stripeRefund = await stripeService.initiateRefund(stripeIntentId, {
      amount: paymentIntent.amount,
      refundApplicationFee: true, // Always refund application fees for automatic refunds
      reason: "requested_by_customer",
    });

    if (
      !stripeRefund ||
      (stripeRefund.status !== "succeeded" && stripeRefund.status !== "pending")
    ) {
      logger.error("Failed to create refund in Stripe", {
        module: "ticket",
        action: "triggerAutomaticRefundFromStripeIntent",
        stripeIntentId,
        refundStatus: stripeRefund?.status,
      });
      return { success: false, error: "Failed to create refund" };
    }

    // Update database records
    await db.transaction(async (tx) => {
      // Update intent status to refunded
      const intentFromDb = await EventTicketIntentService.getByStripIntentId(stripeIntentId);

      if (intentFromDb) {
        await EventTicketIntentService.update(
          intentFromDb.id,
          {
            status: EventTicketIntentStatus.REFUNDED,
            updatedAt: new Date(),
          },
          { tx },
        );

        // Note: No stats updates for automatic refunds from webhook errors
        // because the original transaction stats were never recorded (validation failed)
        // This prevents inconsistent stats where we have refunds but no original revenue
      }
    });

    logger.audit(`Issued automatic refund for payment intent: ${stripeIntentId}`, {
      module: "ticket",
      action: "triggerAutomaticRefundFromStripeIntent",
      stripeIntentId,
      refundId: stripeRefund.id,
      amount: stripeRefund.amount,
      reason,
      metadata,
    });

    return { success: true, refundId: stripeRefund.id };
  } catch (error) {
    logger.error("Error issuing automatic refund from Stripe intent", {
      module: "ticket",
      action: "triggerAutomaticRefundFromStripeIntent",
      stripeIntentId,
      reason,
      error,
    });
    return { success: false, error: error instanceof Error ? error.message : "Unknown error" };
  }
}

/**
 * Updates event, organizer, and tracking link stats when a refund is processed
 * @param transaction - The transaction being refunded
 * @param refundAmount - The amount being refunded
 * @param options - Database transaction options
 */
async function updateRefundStats(
  transaction: NonNullable<Awaited<ReturnType<typeof EventTicketTransactionService.getById>>>,
  refundAmount: number,
  options: { tx?: DBTransaction } = {},
) {
  try {
    // Update event stats using atomic increment/decrement
    if (transaction.eventId) {
      const event = await EventService.getById(transaction.eventId, { serialize: false });
      if (event) {
        // Increment refund amount and decrement organizer earnings
        await EventService.incrementStat(
          event.id,
          "totalRefundAmount",
          refundAmount,
          options.tx ? { tx: options.tx } : undefined,
        );
        await EventService.decrementStat(
          event.id,
          "totalOrganizerEarnings",
          refundAmount,
          options.tx ? { tx: options.tx } : undefined,
        );

        // Update organizer stats - increment refund amount and decrement revenue/sale amounts
        if (event.organizerId) {
          const organizer = await OrganizerService.getById(event.organizerId);
          if (organizer) {
            await OrganizerService.incrementStat(
              organizer.id,
              "totalRefundAmount",
              refundAmount,
              options.tx ? { tx: options.tx } : undefined,
            );
            await OrganizerService.decrementStat(
              organizer.id,
              "totalRevenueAmount",
              refundAmount,
              options.tx ? { tx: options.tx } : undefined,
            );
            await OrganizerService.decrementStat(
              organizer.id,
              "totalSaleAmount",
              refundAmount,
              options.tx ? { tx: options.tx } : undefined,
            );
          }
        }

        // Update tracking link stats if transaction has a tracking link
        if (transaction.intent?.trackingLinkId) {
          const trackingLink = await TrackingLinksService.getById(
            transaction.intent.trackingLinkId,
          );
          if (trackingLink) {
            await TrackingLinksService.decrementStat(
              transaction.intent.trackingLinkId,
              "totalRevenueAmount",
              refundAmount,
              options.tx ? { tx: options.tx } : undefined,
            );
          }
        }
      }
    }

    logger.info("Refund stats updated successfully", {
      module: "ticket",
      action: "updateRefundStats",
      transactionId: transaction.id,
      refundAmount,
    });
  } catch (error) {
    logger.error("Error updating refund stats", {
      module: "ticket",
      action: "updateRefundStats",
      transactionId: transaction.id,
      refundAmount,
      error,
    });

    throw error;
  }
}
