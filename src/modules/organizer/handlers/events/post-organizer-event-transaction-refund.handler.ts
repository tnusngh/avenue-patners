import factory from "@/lib/factory";
import {
  customZValidator,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  getUserMiddleware,
  enforceSameOrganizer,
} from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import logger from "@/lib/logger";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";
import StatusCodes from "@/config/status-codes";
import StripeService from "@/lib/stripe";
import { EventTicketTransactionRefundService } from "@/db/services/event-ticket-transaction-refund.service";
import { EventTicketTransactionRefundStatus, TransactionStatus } from "@/db/schema";
import { db } from "@/db/connection";

const paramSchema = z.object({
  organizerId: z
    .string({ required_error: "Organizer ID is required" })
    .uuid("Please provide a valid organizer ID"),
});

const bodySchema = z.object({
  transactionId: z
    .string({ required_error: "Please provide a transaction ID" })
    .uuid("Please provide a valid transaction ID"),
  reason: z
    .string({ required_error: "Please provide a reason for the refund" })
    .trim()
    .min(1, "Reason cannot be empty"),
  amount: z
    .number({ required_error: "Please provide an amount for the refund" })
    .min(1, "Amount must be greater than 0"),
});

export const postOrganizerEventTransactionRefundHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  customZValidator("param", paramSchema),
  enforceSameOrganizer("params", "organizerId"),
  customZValidator("json", bodySchema),
  async (c) => {
    const { organizerId } = c.req.valid("param");
    const { transactionId, reason, amount } = c.req.valid("json");

    try {
      const transaction = await EventTicketTransactionService.getById(transactionId, {
        withIntent: true,
      });

      if (
        !transaction ||
        !transaction.intent ||
        !transaction?.intent?.stripeIntentId ||
        transaction.organizerId !== organizerId
      ) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "Transaction not found",
          }),
        });
      }

      if (
        amount > transaction.transactionAmount ||
        (transaction?.refundAmount || 0) + amount > transaction.transactionAmount
      ) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: `You can only refund up to ${transaction.transactionAmount - (transaction.refundAmount || 0)} for this transaction.`,
          }),
        });
      }

      // Call the service to issue the refund
      const stripe = new StripeService();

      const stripeRefund = await stripe.initiateRefund(transaction.intent.stripeIntentId, amount);

      if (stripeRefund.status !== "succeeded" && stripeRefund.status !== "pending") {
        throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
          res: c.json({
            message: "Failed to issue refund with Stripe",
          }),
        });
      }

      await db.transaction(async (tx) => {
        // Create a refund record in the database
        await EventTicketTransactionRefundService.create(
          {
            amount,
            transactionId: transaction.id,
            intentId: transaction.intentId ?? "",
            reason: reason,
            stripeRefundId: stripeRefund.id,
            status:
              stripeRefund.status === "succeeded"
                ? EventTicketTransactionRefundStatus.SUCCEEDED
                : EventTicketTransactionRefundStatus.PENDING,
          },
          { tx },
        );

        // update the transaction with the new refund amount
        const newRefundAmount = (transaction.refundAmount || 0) + amount;
        await EventTicketTransactionService.update(
          transaction.id,
          {
            refundAmount: newRefundAmount,
            status:
              newRefundAmount >= transaction.organizerShare
                ? TransactionStatus.REFUNDED
                : TransactionStatus.PARTIALLY_REFUNDED,
          },
          { tx },
        );
      });

      return c.json(
        {
          message: "Refund issued successfully",
        },
        StatusCodes.HTTP_200_OK,
        {
          "Cache-Control": "no-store",
        },
      );
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error issuing refund for event transaction", {
        module: "organizer",
        action: "handler:postOrganizerEventTransactionRefundHandler",
        organizerId,
      });
    }
  },
);
