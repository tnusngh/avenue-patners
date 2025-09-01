import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import logger from "@/lib/logger";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";
import { EventService } from "@/db/services/event.service";
import { OrganizerService } from "@/db/services/organizer.service";
import StatusCodes from "@/config/status-codes";
import { TransactionStatus } from "@/db/schema";
import { db } from "@/db/connection";
import { triggerRefund } from "@/lib/utils/triggerRefundUtil";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";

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
  isCheckinAllowed: z.boolean().optional(),
});

export const postOrganizerEventTransactionRefundHandler = factory.createHandlers(
  PermissionGuards.sales.refund(),
  customZValidator("param", paramSchema),
  customZValidator("json", bodySchema),
  async (c) => {
    const { organizerId } = c.req.valid("param");
    const { transactionId, reason, amount, isCheckinAllowed } = c.req.valid("json");

    try {
      const transaction = await EventTicketTransactionService.getById(transactionId, {
        withIntent: true,
        serialize: true,
      });

      if (!transaction || transaction.organizerId !== organizerId) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "Transaction not found",
          }),
        });
      }

      // The triggerRefund function will handle both cash and Stripe transactions and validate amounts

      const refundResult = await triggerRefund(transaction.id, {
        amount: amount,
        reason: reason,
        refundApplicationFee: false, // Don't refund application fees for manual refunds
      });

      if (!refundResult.success) {
        throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
          res: c.json({
            message: refundResult.error || "Failed to issue refund",
          }),
        });
      }

      // Update the transaction with the new refund amount and stats
      await db.transaction(async (tx) => {
        const newRefundAmount = (transaction.refundAmount || 0) + amount;
        await EventTicketTransactionService.update(
          transaction.id,
          {
            refundAmount: newRefundAmount,
            isCheckinAllowed: isCheckinAllowed,
            status:
              newRefundAmount >= transaction.transactionAmount
                ? TransactionStatus.REFUNDED
                : TransactionStatus.PARTIALLY_REFUNDED,
          },
          { tx },
        );

        // Update event stats with refund amount
        if (transaction.eventId) {
          const event = await EventService.getById(transaction.eventId, { serialize: false });
          if (event) {
            // Update event stats with the refund amount
            await EventService.updateBySlug(
              event.slug,
              {
                stats: {
                  totalRefundAmount: (event.stats?.totalRefundAmount || 0) + amount,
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
                      totalRefundAmount: (organizer.stats?.totalRefundAmount || 0) + amount,
                    },
                  },
                  { tx },
                );
              }
            }
          }
        }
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
