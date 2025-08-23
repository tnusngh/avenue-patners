import StripeService from "@/lib/stripe";
import { EventTicketIntentService } from "@/db/services/event-ticket-intent.service";
import { EventTicketIntentStatus } from "@/db/schema/payments/event_ticket_intent.db";
import { EventTicketTransactionRefundService } from "@/db/services/event-ticket-transaction-refund.service";
import { EventTicketTransactionRefundStatus } from "@/db/schema";
import { EventService } from "@/db/services/event.service";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";
import { OrganizerService } from "@/db/services/organizer.service";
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
    let dbRefundRecord: any = null;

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

        if (options.transactionId) {
          // Create refund record and capture the returned record
          dbRefundRecord = await EventTicketTransactionRefundService.create(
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

        // Update event stats with refund amount
        if (intentFromDb.eventId) {
          const event = await EventService.getById(intentFromDb.eventId, { serialize: false });
          if (event) {
            // Update event stats with the refund amount
            await EventService.updateBySlug(
              event.slug,
              {
                stats: {
                  totalRefundAmount: (event.stats?.totalRefundAmount || 0) + refundAmount,
                },
              },
              { tx },
            );

            // Update organizer stats with the refund amount
            if (event.organizerId) {
              const organizer = await OrganizerService.getById(event.organizerId);
              if (organizer) {
                await OrganizerService.updateById(
                  organizer.id,
                  {
                    stats: {
                      totalRefundAmount: (organizer.stats?.totalRefundAmount || 0) + refundAmount,
                    },
                  },
                  { tx },
                );
              }
            }
          }
        }
      }
    });

    // Send refund email to customer
    try {
      const intentFromDb = await EventTicketIntentService.getByStripIntentId(stripeIntentId);

      if (intentFromDb && intentFromDb.customerEmail) {
        let transaction = null;
        let event = null;
        let organizer = null;

        // Try to get transaction data if transactionId is provided (for manual refunds)
        if (options.transactionId) {
          transaction = await EventTicketTransactionService.getById(options.transactionId, {
            withIntent: true,
          });
        }

        // Get event data from the intent
        if (intentFromDb.eventId) {
          event = await EventService.getById(intentFromDb.eventId);

          // Get organizer data if event is found
          if (event && event.organizerId) {
            organizer = await OrganizerService.getById(event.organizerId);
          }
        }

        if (event) {
          const isManualRefund = options.refundApplicationFee === false; // Manual refunds don't refund app fees

          const refundEmailData: RefundEmailData = {
            customerFirstName: intentFromDb.customerFirstName,
            customerLastName: intentFromDb.customerLastName || undefined,
            customerEmail: intentFromDb.customerEmail,
            event: {
              name: event.name,
              flyer: event.flyer,
              startDate: format(event.startDate, "MM/dd/yyyy"),
              endDate: format(event.endDate, "MM/dd/yyyy"),
              startTime: format(event.startDate, "hh:mm a"),
              endTime: format(event.endDate, "hh:mm a"),
              venue: event.venueName ?? "TBA",
            },
            refund: {
              orderId: transaction?.transactionNumber?.toString() || "N/A",
              refundId: dbRefundRecord?.id || stripeRefund.id, // Use database refund ID if available, fallback to Stripe ID
              amount: `${getCurrencySignFromCode(intentFromDb.currency || "USD")}${stripeRefund.amount / 100}`,
              reason: options.reason,
              date: format(new Date(), "MM/dd/yyyy"),
              originalPurchaseDate: transaction
                ? format(transaction.createdAt, "MM/dd/yyyy")
                : format(intentFromDb.createdAt, "MM/dd/yyyy"),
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
            to: intentFromDb.customerEmail,
            subject: emailSubject,
            html: emailTemplate.html,
            replyTo: organizer?.email || undefined,
          });

          logger.info("Refund email sent successfully", {
            module: "ticket",
            action: "triggerRefund",
            stripeIntentId,
            customerEmail: intentFromDb.customerEmail,
            isManualRefund,
          });
        }
      }
    } catch (emailError) {
      // Don't fail the refund if email sending fails
      logger.error("Failed to send refund email", {
        module: "ticket",
        action: "triggerRefund",
        stripeIntentId,
        error: emailError,
      });
    }

    logger.audit(`Issued refund for payment intent: ${stripeIntentId}`, {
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
