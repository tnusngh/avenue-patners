import StripeService from "@/lib/stripe";
import { EventTicketIntentService } from "@/db/services/event-ticket-intent.service";
import { EventTicketIntentStatus } from "@/db/schema/payments/event_ticket_intent.db";
import { EventTicketTransactionRefundService } from "@/db/services/event-ticket-transaction-refund.service";
import { EventTicketTransactionRefundStatus } from "@/db/schema";
import logger from "@/lib/logger";
import { db } from "@/db/connection";

export interface RefundOptions {
  reason?: string;
  metadata?: Record<string, string>;
  tx?: any; // Database transaction
}

/**
 * Issues a refund for a payment intent and updates the database
 * Can be used for both automatic refunds (failed transactions) and manual refunds
 */
export async function triggerRefund(
  stripeIntentId: string,
  options: {
    amount?: number; // If not provided, refunds full amount
    reason: string;
    refundApplicationFee?: boolean; // Default: true for automatic, false for manual
    transactionId?: string; // Required for manual refunds, optional for automatic
    metadata?: Record<string, string>;
  },
): Promise<{ success: boolean; refundId?: string; error?: string }> {
  try {
    const stripeService = new StripeService();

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

    // Determine refund amount and application fee setting
    const refundAmount = options.amount || paymentIntent.amount;
    const refundApplicationFee = options.refundApplicationFee ?? true; // Default to true

    // Issue refund through Stripe
    const stripeRefund = await stripeService.initiateRefund(stripeIntentId, {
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

    // Update database records
    await db.transaction(async (tx) => {
      // Update intent status to refunded
      const intentFromDb = await EventTicketIntentService.getByStripIntentId(stripeIntentId);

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

        // Create refund record
        await EventTicketTransactionRefundService.create(
          {
            amount: stripeRefund.amount,
            transactionId: options.transactionId || "", // Empty string for failed transactions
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
      }
    });

    logger.info("Refund issued successfully", {
      module: "ticket",
      action: "triggerRefund",
      stripeIntentId,
      refundId: stripeRefund.id,
      amount: stripeRefund.amount,
      reason: options.reason,
      metadata: options.metadata,
    });

    return { success: true, refundId: stripeRefund.id };
  } catch (error) {
    logger.error("Error issuing refund", {
      module: "ticket",
      action: "triggerRefund",
      stripeIntentId,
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
  stripeIntentId: string,
  reason: string,
  metadata?: Record<string, string>,
): Promise<{ success: boolean; refundId?: string; error?: string }> {
  return triggerRefund(stripeIntentId, {
    reason,
    refundApplicationFee: true, // Always refund application fees for automatic refunds
    metadata,
  });
}
