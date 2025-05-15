import { type WebhookContext } from "@/modules/webhook/types";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import type Stripe from "stripe";
import StripeService from "@/lib/stripe";
import { EventTicketIntentService } from "@/db/services/event-ticket-intent.service";
import { EventTicketIntentStatus } from "@/db/schema/payments/event_ticket_intent.db";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";
import { TransactionStatus } from "@/db/schema/event/event_tickets_transactions.db";
import { EventTicketService } from "@/db/services/event-ticket.service";
import { EventCounterService } from "../../../db/services/event-counter.service";
import { EventTicketIntentItemsService } from "@/db/services/event-ticket-intent-items.service";

export async function handleEventTicketIntentSucceeded(c: WebhookContext) {
  try {
    const event = c.get("stripeEvent");
    const eventObj = event.data.object as Stripe.PaymentIntent;
    const stripeIntentId = eventObj.id;

    const stripeService = new StripeService();

    const intentFromAPI = await stripeService.getPaymentIntent(stripeIntentId);

    if (!intentFromAPI) {
      throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
        res: c.json({
          message: "Payment intent not found",
        }),
      });
    }

    const stripeFee = intentFromAPI.latest_charge.balance_transaction.fee ?? 0;
    const netAmount = intentFromAPI.latest_charge.balance_transaction.net ?? 0;
    const metaData = intentFromAPI.metadata;

    const intentFromDb = await EventTicketIntentService.getByStripIntentId(stripeIntentId);

    if (!intentFromDb) {
      // TODO: trigger a refund for this payment intent

      throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
        res: c.json({
          message: "Payment intent not found in db",
        }),
      });
    }

    // check if transaction already exists for this payment intent
    const existingTransaction = await EventTicketTransactionService.getByIntentId(intentFromDb.id);

    if (existingTransaction) {
      logger.info("Event ignored", {
        module: "ticket",
        action: "webhook:handleEventTicketIntentSucceeded",
        message: "Transaction already exists for this payment intent",
      });

      return c.json(
        { message: "Transaction with same intent already exists", payload: event.data.object },
        StatusCodes.HTTP_200_OK,
      );
    }

    // Get all ticket items for this intent
    const ticketItems = await EventTicketIntentItemsService.getByIntentId(intentFromDb.id);

    if (!ticketItems.length) {
      throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
        res: c.json({
          message: "No ticket items found for this intent",
        }),
      });
    }

    // Validate all tickets are available
    for (const item of ticketItems) {
      const ticket = await EventTicketService.getById(item.ticketId);

      if (!ticket) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: `Ticket with id ${item.ticketId} not found`,
          }),
        });
      }

      if (ticket.currentQuantity < item.ticketQuantity) {
        // TODO: if ticket is not available, issue a refund
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: `Not enough tickets available for ${ticket.name}`,
          }),
        });
      }
    }

    // set payment intent to succeeded in db
    await EventTicketIntentService.update(intentFromDb.id, {
      status: EventTicketIntentStatus.SUCCEEDED,
      succeededAt: intentFromAPI?.latest_charge?.created
        ? new Date(intentFromAPI.latest_charge?.created * 1000)
        : new Date(),
      updatedAt: new Date(),
    });

    const saleReference = await EventCounterService.generateSaleReference(metaData.eventId);

    // Create transactions for each ticket type
    await Promise.all(
      ticketItems.map(async (item) => {
        const ticket = await EventTicketService.getById(item.ticketId);
        if (!ticket) return;

        // Calculate amounts for this ticket type
        const ticketTotalAmount = item.ticketPrice * item.ticketQuantity;
        const ticketPlatformFee = Math.floor(
          (ticketTotalAmount * 0.09 * item.ticketQuantity) / ticketItems.length,
        );
        const ticketStripeFee = Math.floor(stripeFee / ticketItems.length);
        const ticketOrganizerShare = ticketTotalAmount - ticketPlatformFee;

        // Create transaction
        await EventTicketTransactionService.create({
          saleReference: saleReference,
          currency: intentFromAPI.currency,
          customerId: metaData.customerId,
          eventId: metaData.eventId,
          intentId: intentFromDb.id,
          organizerId: metaData.organizerId,
          platformFee: ticketPlatformFee,
          organizerShare: ticketOrganizerShare,
          status: TransactionStatus.COMPLETED,
          stripeChargeId: intentFromAPI.latest_charge.id,
          ticketId: item.ticketId,
          ticketQuantity: item.ticketQuantity,
          stripeFee: ticketStripeFee,
          totalAmount: ticketTotalAmount,
          receiptUrl: intentFromAPI.latest_charge.receipt_url,
          netTransactionAmount: Math.floor(netAmount / ticketItems.length),
          ticketPrice: item.ticketPrice.toString(),
        });

        // Update ticket quantity
        await EventTicketService.updateById(
          item.ticketId,
          {
            currentQuantity: ticket.currentQuantity - item.ticketQuantity,
            updatedAt: new Date(),
          },
          {
            eventSlug: metaData.eventSlug,
          },
        );
      }),
    );

    // add sale ref in stripe
    await stripeService.updateConnectedAccountPaymentIntent(stripeIntentId, {
      metadata: {
        saleReference: saleReference,
      },
    });

    // TODO: send email to user with ticket details and receipt

    return c.json(
      { message: "Event ignored", payload: event.data.object },
      StatusCodes.HTTP_200_OK,
    );
  } catch (err) {
    if (err instanceof HTTPException) {
      throw err;
    }

    logger.error("Error handling event ticket intent succeeded", {
      module: "ticket",
      action: "webhook:handleEventTicketIntentSucceeded",
      error: err,
    });

    throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
      res: c.json({
        message: "Internal server error",
      }),
    });
  }
}
