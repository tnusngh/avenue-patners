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
import { db } from "@/db/connection";
import { EventPromoService } from "@/db/services/event-promo.service";
import { Mailer } from "@/lib/mailer";
import { generateTicketPurchaseSuccessTemplate } from "@/constants/mail-templates";
import { format } from "date-fns";
import { getCurrencySignFromCode } from "@/lib/helpers";

// WARNING: 🚨 If you are editing the logic, make sure it's in sync with free ticket logic in post-event-ticket-intent.handler.ts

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

    if (!organizer || organizer.deletedAt) {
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

    if (!eventFromDb || eventFromDb.deletedAt || !eventFromDb.isActive) {
      // TODO: trigger a refund for this payment
      throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
        res: c.json({
          message: "Event not found",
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

    // check if transaction already exists for this payment intent
    const existingTransaction = await EventTicketTransactionService.getByIntentId(intentFromDb.id);

    // TODO: we need to add a queue to handle this case
    if (existingTransaction) {
      logger.info("Duplicate webhook event received, ignoring it.", {
        module: "ticket",
        action: "webhook:handleEventTicketIntentSucceeded",
        transactionId: existingTransaction.id,
        intentId: intentFromDb.id,
        stripeIntentId,
      });

      return c.json(
        { message: "Transaction with same intent already exists", payload: event.data.object },
        StatusCodes.HTTP_200_OK,
      );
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
    const basePrice = cart.tickets.reduce((acc, ticket) => acc + ticket.price * ticket.quantity, 0);
    const transactionFee = basePrice > 0 ? 89 : 0;
    const platformFee = Math.floor(basePrice * 0.09) + transactionFee;
    const platformShare = Math.floor(basePrice * 0.09) + transactionFee - stripeFee; // 9% of base price
    const organizerShare = basePrice;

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

      const currentQuantity = ticketDetails.quantity - ticketDetails.soldQuantity;

      if (currentQuantity < ticket.quantity) {
        // TODO: if ticket is not available, issue a refund
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: `Not enough tickets available for ${ticketDetails.name}`,
          }),
        });
      }
    }

    await db.transaction(async (tx) => {
      // set payment intent to succeed in db
      await EventTicketIntentService.update(
        intentFromDb.id,
        {
          status: EventTicketIntentStatus.SUCCEEDED,
          succeededAt: intentFromAPI?.latest_charge?.created
            ? new Date(intentFromAPI.latest_charge?.created * 1000)
            : new Date(),
          updatedAt: new Date(),
        },
        {
          tx,
        },
      );

      const saleReference = await EventCounterService.generateSaleReference(metaData.eventId);

      // Create a single transaction for the entire cart
      const newTransaction = await EventTicketTransactionService.create(
        {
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
          customerFirstName: intentFromDb.customerFirstName,
          customerLastName: intentFromDb.customerLastName,
          customerEmail: intentFromDb.customerEmail,
        },
        {
          tx,
        },
      );

      // --- Per-ticket promo stats update ---
      // Map to track promoCode usage per ticket
      const promoCodeUsage: Record<string, string[]> = {};
      for (const ticket of cart.tickets) {
        if (ticket.promoCode) {
          if (!promoCodeUsage[ticket.promoCode]) promoCodeUsage[ticket.promoCode] = [];
          promoCodeUsage[ticket.promoCode].push(ticket.ticketId);
        }
      }
      // For each promoCode used, check if it is valid for all associated ticketIds
      for (const [promoCode, ticketIds] of Object.entries(promoCodeUsage)) {
        const promo = await EventPromoService.getPromoByCode(metaData.eventId, promoCode);
        if (!promo) {
          throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
            res: c.json({ message: `Promo code '${promoCode}' is invalid.` }),
          });
        }
        const promoTickets = await EventPromoService.getPromoTicketIds(promo.id);
        const promoTicketIds = promoTickets.map((pt) => pt.ticketId);
        // If promo is not valid for all ticketIds, throw error
        const invalidTicketIds = ticketIds.filter((id) => !promoTicketIds.includes(id));
        if (invalidTicketIds.length > 0) {
          throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
            res: c.json({
              message: `Promo code '${promoCode}' is not valid for ticket(s): ${invalidTicketIds.join(", ")}. Please check your promo code and try again.`,
            }),
          });
        }
      }
      // For each ticket, update promo stats if promoCode is present
      for (const ticket of cart.tickets) {
        if (ticket.promoCode) {
          const promo = await EventPromoService.getPromoByCode(metaData.eventId, ticket.promoCode);
          if (promo) {
            const basePrice = ticket.price * ticket.quantity;
            let discountAmount = 0;
            if (promo.discountType === "percent") {
              discountAmount = basePrice * (Number(promo.discountValue) / 100);
            } else {
              discountAmount = Number(promo.discountValue) * ticket.quantity;
            }
            if (discountAmount > basePrice) discountAmount = basePrice;
            const revenue = basePrice - discountAmount;
            await EventPromoService.incrementPromoStats(promo.id, {
              discountAmount,
              revenue,
            });
          }
        }
      }
      // --- End per-ticket promo stats update ---

      // Update ticket quantities
      await Promise.all(
        cart.tickets.map(async (ticket) => {
          const ticketDetails = await EventTicketService.getById(ticket.ticketId);
          if (!ticketDetails) return;

          await EventTicketService.updateById(
            ticket.ticketId,
            {
              soldQuantity: ticketDetails.soldQuantity + ticket.quantity,
              updatedAt: new Date(),
            },
            {
              tx,
            },
          );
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
      await OrganizerService.updateById(
        organizer.id,
        {
          stats: {
            totalRevenueAmount: (organizer?.stats?.totalRevenueAmount ?? 0) + organizerShare,
            totalSaleAmount: (organizer?.stats?.totalSaleAmount ?? 0) + totalAmount,
          },
        },
        {
          tx,
        },
      );

      // update event total earnings
      await EventService.updateBySlug(
        metaData.eventSlug,
        {
          stats: {
            totalOrganizerEarnings:
              (eventFromDb?.stats?.totalOrganizerEarnings || 0) + organizerShare,
            totalPlatformEarnings: (eventFromDb?.stats?.totalPlatformEarnings || 0) + platformShare,
            totalTicketsSold: (eventFromDb?.stats?.totalTicketsSold || 0) + totalTickets,
          },
        },
        {
          tx,
        },
      );

      // update organizer customer
      const existingCustomer = await OrganizerCustomersService.getByCustomerAndOrganizerId(
        metaData.customerId,
        organizer.id,
      );

      if (existingCustomer) {
        await OrganizerCustomersService.update(
          metaData.customerId,
          organizer.id,
          {
            ticketsBought: existingCustomer.ticketsBought + totalTickets,
            totalTicketAmountSpent: existingCustomer.totalTicketAmountSpent + organizerShare,
            lastBoughtAt: new Date(),
          },
          {
            tx,
          },
        );
      } else {
        // Create a new customer if it doesn't exist
        await OrganizerCustomersService.create({
          customerId: metaData.customerId,
          organizerId: organizer.id,
          ticketsBought: totalTickets,
          // TODO: verify this formula with yash
          totalTicketAmountSpent: cart.totalAmount - platformFee,
          lastBoughtAt: new Date(),
        });
      }

      // add sale ref in stripe
      await stripeService.updateConnectedAccountPaymentIntent(stripeIntentId, {
        metadata: {
          saleReference: saleReference,
        },
      });

      const qrData = {
        transactionId: newTransaction.id,
        organizerId: organizer.id,
        eventId: eventFromDb.id,
        eventSlug: eventFromDb.slug,
        customerId: intentFromDb.customerId,
        customerEmail: intentFromDb.customerEmail,
        customerFirstName: intentFromDb.customerFirstName,
        customerLastName: intentFromDb.customerLastName ?? undefined,
        tickets: cart.tickets.map((ticket) => ({
          ticketId: ticket.ticketId,
          name: ticket.name,
          quantity: ticket.quantity,
        })),
        totalTickets: totalTickets,
      };

      const emailTemplate = await generateTicketPurchaseSuccessTemplate({
        orderId: newTransaction.transactionNumber.toString(),
        date: format(newTransaction.createdAt, "dd/MM/yyyy"),
        customerFirstName: newTransaction.customerFirstName,
        customerLastName: newTransaction.customerLastName ?? "",
        event: {
          name: eventFromDb.name,
          flyer: eventFromDb.flyer,
          startDate: format(eventFromDb.startDate, "dd/MM/yyyy"),
          endDate: format(eventFromDb.endDate, "dd/MM/yyyy"),
          startTime: format(eventFromDb.startDate, "hh:mm a"),
          endTime: format(eventFromDb.endDate, "hh:mm a"),
          venue: eventFromDb.venueName,
        },
        tickets: cart.tickets.map((ticket) => ({
          name: ticket.name,
          quantity: ticket.quantity,
          price: ticket.price / 100,
        })),
        totalQty: totalTickets,
        platformFee: `${getCurrencySignFromCode(newTransaction.currency)}${platformFee / 100}`,
        totalPrice: `${getCurrencySignFromCode(newTransaction.currency)}${totalAmount / 100}`,
        organizer: {
          phone: organizer.phone,
          email: organizer.email,
        },
        qrData: qrData,
      });

      const mailer = new Mailer();
      mailer.sendMail({
        to: intentFromDb.customerEmail,
        subject: `Your purchase of ${eventFromDb.name} ticket is successful`,
        html: emailTemplate.html,
        attachments: emailTemplate.attachments,
      });
    });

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
