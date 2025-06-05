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
import { EventCounterService } from "@/db/services/event-counter.service";
import { EventTicketCartService } from "@/db/services/event-ticket-cart.service";
import { EventService } from "@/db/services/event.service";
import { OrganizerService } from "@/db/services/organizer.service";
import { OrganizerCustomersService } from "@/db/services/organizer-customers.service";

export async function webhookEventTicketIntentSuccessHandler(c: WebhookContext) {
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

    // Check if an organizer exists in db
    const organizer = await OrganizerService.getById(metaData.organizerId);

    if (!organizer) {
      // TODO: trigger a refund for this payment intent
      throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
        res: c.json({
          message: "Organizer not found",
        }),
      });
    }

    // check if the event still exists and is active
    const eventFromDb = await EventService.getById(metaData.eventId, {
      serialize: false,
    });

    if (!eventFromDb) {
      // TODO: trigger a refund for this payment
      throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
        res: c.json({
          message: "Event not found",
        }),
      });
    }

    if (!eventFromDb.isActive) {
      // TODO: trigger a refund for this payment

      throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
        res: c.json({
          message: "Event is not active",
        }),
      });
    }

    const intentFromDb = await EventTicketIntentService.getByStripIntentId(stripeIntentId);

    if (!intentFromDb) {
      // TODO: trigger a refund for this payment intent
      throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
        res: c.json({
          message: "Payment intent not found in db",
        }),
      });
    }

    // Get the cart for this intent
    const cart = await EventTicketCartService.getById(intentFromDb.cartId);

    if (!cart) {
      throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
        res: c.json({
          message: "Cart not found",
        }),
      });
    }

    // Calculate amounts for the entire cart
    const totalAmount = cart.totalAmount;
    const platformFee = Math.floor(totalAmount * 0.09);
    const organizerShare = totalAmount - platformFee;

    // check if transaction already exists for this payment intent
    const existingTransaction = await EventTicketTransactionService.getByIntentId(intentFromDb.id);

    // TODO: we need to add a queue to handle this case
    if (existingTransaction) {
      logger.info("Event processing", {
        module: "ticket",
        action: "webhook:handleEventTicketIntentSucceeded",
        message:
          "Transaction exists for this payment intent, checking metadata and ticket quantities",
        transactionId: existingTransaction.id,
        intentId: intentFromDb.id,
        stripeIntentId,
      });

      // Get the cart for this intent
      const cart = await EventTicketCartService.getById(intentFromDb.cartId);
      if (!cart) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "Cart not found",
          }),
        });
      }

      const totalTickets = cart.tickets.reduce((acc, ticket) => acc + ticket.quantity, 0);

      // Verify and update ticket quantities
      for (const ticket of cart.tickets) {
        const ticketDetails = await EventTicketService.getById(ticket.ticketId);
        if (!ticketDetails) continue;

        // If the ticket quantity hasn't been reduced yet, update it
        if (ticketDetails.currentQuantity >= ticket.quantity) {
          await EventTicketService.updateById(ticket.ticketId, {
            currentQuantity: ticketDetails.currentQuantity - ticket.quantity,
            updatedAt: new Date(),
          });

          logger.info("Updated ticket quantity", {
            module: "ticket",
            action: "webhook:handleEventTicketIntentSucceeded",
            ticketId: ticket.ticketId,
            oldQuantity: ticketDetails.currentQuantity,
            newQuantity: ticketDetails.currentQuantity - ticket.quantity,
          });
        }
      }

      // update organizer revenue and sales
      await OrganizerService.updateById(organizer.id, {
        totalRevenueAmount: organizer.totalRevenueAmount + existingTransaction.platformFee,
        totalSaleAmount: organizer.totalSaleAmount + existingTransaction.transactionAmount,
      });

      // update event total earnings
      await EventService.update(metaData.eventSlug, {
        totalOrganizerEarnings: eventFromDb.totalOrganizerEarnings + organizerShare,
        totalPlatformEarnings: eventFromDb.totalPlatformEarnings + platformFee,
      });

      // Check if sale reference is present in Stripe metadata
      if (!intentFromAPI.metadata.saleReference && existingTransaction.saleReference) {
        // Update sale reference in Stripe if it's missing
        await stripeService.updateConnectedAccountPaymentIntent(stripeIntentId, {
          metadata: {
            saleReference: existingTransaction.saleReference,
          },
        });

        logger.info("Updated sale reference in Stripe metadata", {
          module: "ticket",
          action: "webhook:handleEventTicketIntentSucceeded",
          transactionId: existingTransaction.id,
          saleReference: existingTransaction.saleReference,
        });
      }

      // add customer to organizer's list of customers
      await OrganizerCustomersService.create({
        organizerId: organizer.id,
        customerId: metaData.customerId,
        ticketsBought: totalTickets,
        lastBoughtAt: new Date(),
      });

      return c.json(
        { message: "Transaction with same intent already exists", payload: event.data.object },
        StatusCodes.HTTP_200_OK,
      );
    }

    const totalTickets = cart.tickets.reduce((acc, ticket) => acc + ticket.quantity, 0);

    // Validate all tickets are available
    for (const ticket of cart.tickets) {
      const ticketDetails = await EventTicketService.getById(ticket.ticketId);

      if (!ticketDetails) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: `Ticket with id ${ticket.ticketId} not found`,
          }),
        });
      }

      if (ticketDetails.currentQuantity < ticket.quantity) {
        // TODO: if ticket is not available, issue a refund
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: `Not enough tickets available for ${ticketDetails.name}`,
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

    // Create a single transaction for the entire cart
    await EventTicketTransactionService.create({
      saleReference: saleReference,
      currency: intentFromAPI.currency,
      customerId: metaData.customerId,
      eventId: metaData.eventId,
      intentId: intentFromDb.id,
      organizerId: metaData.organizerId,
      platformFee: platformFee,
      organizerShare: organizerShare,
      status: TransactionStatus.COMPLETED,
      stripeChargeId: intentFromAPI.latest_charge.id,
      cartId: cart.id,
      transactionAmount: totalAmount,
      stripeFee: stripeFee,
      receiptUrl: intentFromAPI.latest_charge.receipt_url,
      netTransactionAmount: netAmount,
    });

    // Update ticket quantities
    await Promise.allSettled(
      cart.tickets.map(async (ticket) => {
        const ticketDetails = await EventTicketService.getById(ticket.ticketId);
        if (!ticketDetails) return;

        await EventTicketService.updateById(ticket.ticketId, {
          currentQuantity: ticketDetails.currentQuantity - ticket.quantity,
          updatedAt: new Date(),
        });
      }),
    );

    // Invalidate the event cache once after all tickets are updated
    try {
      await EventTicketService.invalidateEventCache(metaData.eventSlug);
      await EventService.invalidateEventCaches({
        eventSlug: metaData.eventSlug,
        organizerId: metaData.organizerId,
      });
    } catch (err) {
      logger.warn("Failed to invalidate caches, but tickets were updated successfully", {
        module: "ticket",
        action: "webhook:handleEventTicketIntentSucceeded",
        eventSlug: metaData.eventSlug,
        error: err,
      });
    }

    // Update organizer revenue and sales
    await OrganizerService.updateById(organizer.id, {
      totalRevenueAmount: organizer.totalRevenueAmount + organizerShare,
      totalSaleAmount: organizer.totalSaleAmount + totalAmount,
      updatedAt: new Date(),
    });

    // update event total earnings
    await EventService.update(metaData.eventSlug, {
      totalOrganizerEarnings: eventFromDb.totalOrganizerEarnings + organizerShare,
      totalPlatformEarnings: eventFromDb.totalPlatformEarnings + platformFee,
    });

    // add customer to organizer's list of customers
    await OrganizerCustomersService.create({
      organizerId: organizer.id,
      customerId: metaData.customerId,
      ticketsBought: totalTickets,
      lastBoughtAt: new Date(),
    });

    // add sale ref in stripe
    await stripeService.updateConnectedAccountPaymentIntent(stripeIntentId, {
      metadata: {
        saleReference: saleReference,
      },
    });

    // TODO: send email to user with ticket details and receipt

    return c.json(
      { message: "Event processed successfully", payload: event.data.object },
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
