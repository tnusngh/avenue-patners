import { type WebhookContext } from "@/modules/webhook/types";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import type Stripe from "stripe";
import StripeService from "@/lib/stripe";
import { EventTicketIntentService } from "@/db/services/event-ticket-intent.service";
import { EventTicketIntentStatus } from "@/db/schema/payments/event_ticket_intent.db";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";
import {
  TransactionStatus,
  TicketTransactionType,
  TicketTransactionPaymentMethod,
  TicketTransactionCheckinStatus,
  type NewEventCheckinsItem,
} from "@/db/schema";
import { EventTicketService } from "@/db/services/event-ticket.service";
import { EventCounterService } from "@/db/services/event-counter.service";
import { EventTicketCartService } from "@/db/services/event-ticket-cart.service";
import { EventService } from "@/db/services/event.service";
import { OrganizerService } from "@/db/services/organizer.service";
import { OrganizerCustomersService } from "@/db/services/organizer-customers.service";
import { db } from "@/db/connection";
import { EventPromoService } from "@/db/services/event-promo.service";
import { EventPromoDiscountType, CartStatus } from "@/db/schema";
import { Mailer } from "@/lib/mailer";
import { generateTicketPurchaseSuccessTemplate } from "@/constants/mail-templates";
import { format } from "date-fns";
import { getCurrencySignFromCode } from "@/lib/helpers";
import { triggerAutomaticRefundFromStripeIntent } from "@/lib/utils/triggerRefundUtil";
import { EventCheckinService } from "@/db/services/event-checkin.service";
import { EventCheckinItemService } from "@/db/services/event-checkin-item.service";
import { OrganizerMemberService } from "@/db/services/organizer-members.service";
import { TrackingLinksService } from "@/db/services/tracking-link.service";
import { io } from "@/index";
import { formatInTimeZone } from "date-fns-tz";
import { EventTicketTransactionsQrsService } from "../../../db/services/event-ticket-transactions-qr.service";

// WARNING: 🚨 If you are editing the logic, make sure it's in sync with free ticket logic in post-event-ticket-intent.handler.ts

export async function webhookEventTicketIntentSuccessHandler(c: WebhookContext) {
  let stripeIntentId: string | undefined;

  try {
    const event = c.get("stripeEvent");
    const eventObj = event.data.object as Stripe.PaymentIntent;
    stripeIntentId = eventObj.id;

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

    // Skip processing for platform topup payments (they have their own flow)
    if (metaData.type === "platform_balance_topup") {
      logger.info("Skipping platform topup payment in ticket webhook handler", {
        module: "ticket",
        action: "webhook:handleEventTicketIntentSucceeded:skipPlatformTopup",
        stripeIntentId,
        organizerId: metaData.organizerId,
      });

      return c.json(
        { message: "Platform topup payment - skipped ticket processing" },
        StatusCodes.HTTP_200_OK,
      );
    }

    // Check if an organizer exists in db
    const organizer = await OrganizerService.getById(metaData.organizerId);

    if (!organizer || organizer.deletedAt) {
      // Issue refund for this payment intent
      await triggerAutomaticRefundFromStripeIntent(stripeIntentId, "organizer_not_found", {
        organizerId: metaData.organizerId,
      });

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
      // Issue refund for this payment
      await triggerAutomaticRefundFromStripeIntent(stripeIntentId, "event_not_found_or_inactive", {
        eventId: metaData.eventId,
      });

      throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
        res: c.json({
          message: "Event not found",
        }),
      });
    }

    // Check if this is a walkin card or tap to pay payment
    const isWalkinCardPayment = metaData.paymentMethod === "walkin_card";
    const isWalkinTapToPayPayment = metaData.paymentMethod === "walkin_tap_to_pay";
    const isWalkinStripePayment = isWalkinCardPayment || isWalkinTapToPayPayment;

    // Get the intent from database using the Stripe intent ID
    const intentFromDb = await EventTicketIntentService.getByStripIntentId(stripeIntentId);

    if (!intentFromDb) {
      // Issue refund for this payment intent
      await triggerAutomaticRefundFromStripeIntent(stripeIntentId, "intent_not_found_in_db");

      throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
        res: c.json({
          message: "Payment intent not found in db",
        }),
      });
    }

    // Get the cart for this intent
    const cart = await EventTicketCartService.getById(intentFromDb.cartId);

    if (!cart) {
      // Issue refund for this payment intent
      await triggerAutomaticRefundFromStripeIntent(stripeIntentId, "cart_not_found");

      throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
        res: c.json({
          message: "Cart not found",
        }),
      });
    }

    // For walkin card or tap to pay payments, check if transaction already exists
    if (isWalkinStripePayment) {
      const existingTransaction = await EventTicketTransactionService.getByIntentId(
        intentFromDb.id,
      );

      if (existingTransaction) {
        logger.info("Duplicate webhook event received for walkin stripe payment, ignoring it.", {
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
    }

    // For regular online payments, check if transaction already exists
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

    // Calculate amounts for the entire cart
    const totalAmount = cart.totalAmount;
    const basePrice = cart.tickets.reduce((acc, ticket) => acc + ticket.price * ticket.quantity, 0);

    // Apply promo discount if exists
    let discountedBasePrice = basePrice;
    let discountAmount = 0;

    if (intentFromDb.promoId && intentFromDb.promoCode) {
      const promoForCalculation = await EventPromoService.getPromoByCode(
        metaData.eventId,
        intentFromDb.promoCode,
      );
      if (promoForCalculation) {
        if (promoForCalculation.discountType === EventPromoDiscountType.PERCENT) {
          discountAmount = basePrice * (Number(promoForCalculation.discountValue) / 100);
        } else {
          discountAmount = Number(promoForCalculation.discountValue);
        }
        if (discountAmount > basePrice) {
          discountAmount = basePrice;
        }
        discountedBasePrice = basePrice - discountAmount;
      }
    }

    const totalTickets = cart.tickets.reduce((acc, ticket) => acc + ticket.quantity, 0);

    // Calculate paid tickets count (only count tickets that have a price > 0)
    const paidTicketsCount = cart.tickets.reduce((acc, ticket) => {
      return acc + (ticket.price > 0 ? ticket.quantity : 0);
    }, 0);

    // Check if there are any originally paid tickets (for platform fee calculation)
    const hasPaidTickets = paidTicketsCount > 0;

    let platformFee = 0;
    let transactionFee = 0;

    // If a promo code fully discounts the payable amount, we should not charge any fees.
    const isFullyDiscountedByPromo =
      !!intentFromDb.promoCode && basePrice > 0 && discountedBasePrice === 0;

    if (isFullyDiscountedByPromo) {
      platformFee = 0;
      transactionFee = 0;
    } else if (hasPaidTickets) {
      // Platform fee percentage should be calculated on the discounted amount
      const platformFeePercentage = Math.floor(
        discountedBasePrice * (organizer.platformFeePercentage / 100),
      );
      transactionFee = organizer.platformFeePerTicket * paidTicketsCount;
      platformFee = platformFeePercentage + transactionFee;
    } else {
      // No platform fees for free tickets only
      platformFee = 0;
      transactionFee = 0;
    }

    const platformShare = platformFee - stripeFee;
    const organizerShare = discountedBasePrice;

    // Validate all tickets are available
    for (const ticket of cart.tickets) {
      const ticketDetails = await EventTicketService.getById(ticket.ticketId);

      if (!ticketDetails) {
        // Issue refund for this payment intent
        await triggerAutomaticRefundFromStripeIntent(stripeIntentId, "ticket_not_found", {
          ticketId: ticket.ticketId.toString(),
        });

        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: `Ticket with id ${ticket.ticketId} not found`,
          }),
        });
      }

      const currentQuantity = (ticketDetails.quantity || 0) - (ticketDetails.soldQuantity || 0);

      if (currentQuantity < ticket.quantity) {
        // Issue refund if ticket is not available
        await triggerAutomaticRefundFromStripeIntent(
          stripeIntentId,
          "insufficient_ticket_quantity",
          {
            ticketId: ticket.ticketId.toString(),
            requestedQuantity: ticket.quantity.toString(),
            availableQuantity: currentQuantity.toString(),
          },
        );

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
          customerId:
            metaData.customerId && metaData.customerId.trim() !== "" ? metaData.customerId : null,
          eventId: metaData.eventId,
          intentId: intentFromDb.id,
          organizerId: metaData.organizerId,
          platformFee: platformFee,
          organizerShare: organizerShare,
          organizerShareWithoutPromo: basePrice,
          status: TransactionStatus.COMPLETED,
          stripeChargeId: intentFromAPI.latest_charge.id,
          cartId: cart.id,
          transactionAmount: intentFromAPI.amount,
          stripeFee: stripeFee,
          receiptUrl: intentFromAPI.latest_charge.receipt_url,
          netTransactionAmount: netAmount,
          customerFirstName: intentFromDb.customerFirstName,
          customerLastName: intentFromDb.customerLastName,
          customerEmail: intentFromDb.customerEmail,
          promoId: intentFromDb.promoId,
          promoCode: intentFromDb.promoCode,
          trackingLinkId: intentFromDb.trackingLinkId,
          cardLastFour: intentFromAPI.latest_charge.payment_method_details?.card?.last4 ?? null,
          // For walkin card or tap to pay payments, set transaction type and payment method
          ...(isWalkinStripePayment && {
            transactionType: TicketTransactionType.MANUAL_SELL,
            paymentMethod:
              metaData && metaData.paymentMethod && metaData.paymentMethod === "walkin_tap_to_pay"
                ? TicketTransactionPaymentMethod.TAP_TO_PAY
                : TicketTransactionPaymentMethod.CARD,
            manualSellSoldBy: metaData.manualSellSoldBy || null,
          }),
        },
        {
          tx,
        },
      );

      // Update promo stats if promo was used
      if (intentFromDb.promoId && intentFromDb.promoCode) {
        const promoFromDb = await EventPromoService.getPromoByCode(
          metaData.eventId,
          intentFromDb.promoCode,
        );
        if (promoFromDb) {
          // Use atomic increment for promo stats
          await EventPromoService.incrementStat(
            promoFromDb.id,
            "totalRedeemed",
            discountedBasePrice,
            { tx },
          );
          await EventPromoService.incrementStat(promoFromDb.id, "timesUsed", paidTicketsCount, {
            tx,
          });
        }
      }

      // Update ticket quantities
      await Promise.all(
        cart.tickets.map(async (ticket) => {
          const ticketDetails = await EventTicketService.getById(ticket.ticketId);
          if (!ticketDetails) return;

          await EventTicketService.updateById(
            ticket.ticketId,
            {
              soldQuantity: (ticketDetails.soldQuantity || 0) + ticket.quantity,
              updatedAt: new Date(),
            },
            {
              tx,
            },
          );
        }),
      );

      // Mark cart as purchased
      await EventTicketCartService.update(cart.id, { status: CartStatus.PURCHASED }, { tx });

      // Update organizer stats using atomic increment
      await OrganizerService.incrementStat(organizer.id, "totalRevenueAmount", organizerShare, {
        tx,
      });
      await OrganizerService.incrementStat(
        organizer.id,
        "totalSaleAmount",
        intentFromDb.totalAmount,
        { tx },
      );
      await OrganizerService.incrementStat(organizer.id, "totalTicketsSold", totalTickets, { tx });

      // Update event stats using atomic increment
      await EventService.incrementStat(eventFromDb.id, "totalOrganizerEarnings", organizerShare, {
        tx,
      });
      await EventService.incrementStat(eventFromDb.id, "totalPlatformEarnings", platformShare, {
        tx,
      });
      await EventService.incrementStat(eventFromDb.id, "totalTicketsSold", totalTickets, { tx });

      // Update tracking link stats if tracking link was used
      if (intentFromDb.trackingLinkId) {
        const trackingLink = await TrackingLinksService.getById(intentFromDb.trackingLinkId);

        if (trackingLink) {
          // Use atomic increment for tracking link stats
          await TrackingLinksService.incrementStat(
            trackingLink.id,
            "totalTicketsSold",
            totalTickets,
            { tx },
          );
          await TrackingLinksService.incrementStat(
            trackingLink.id,
            "totalRevenueAmount",
            organizerShare,
            { tx },
          );
        }
      }

      // update organizer customer
      if (metaData.customerId && metaData.customerId.trim() !== "") {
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
            totalTicketAmountSpent: cart.totalAmount - platformFee,
            lastBoughtAt: new Date(),
          });
        }
      }

      // Auto checkin if enabled in metadata (for walkin card or tap to pay payments)
      const shouldAutoCheckin = metaData.autoCheckin === "true";

      if (shouldAutoCheckin && isWalkinStripePayment && metaData.manualSellSoldBy) {
        const checkinItems: Omit<NewEventCheckinsItem, "checkinId">[] = [];

        // Prepare checkin items for each ticket
        for (const ticket of cart.tickets) {
          const ticketDetails = await EventTicketService.getById(ticket.ticketId);
          if (!ticketDetails) continue;

          const cartTicketItem = cart.tickets.find((item) => ticketDetails.id === item.ticketId);

          if (cartTicketItem && cartTicketItem?.id) {
            checkinItems.push({
              cartItemId: cartTicketItem.id,
              checkinQuantity: ticket.quantity,
              ticketId: ticketDetails.id,
            });
          }
        }

        if (checkinItems.length > 0) {
          // Create checkin record
          const checkin = await EventCheckinService.create(
            {
              eventId: newTransaction.eventId,
              transactionId: newTransaction.id,
              customerId: newTransaction.customerId,
              checkedInBy: metaData.manualSellSoldBy,
              checkinQuantity: totalTickets,
            },
            {
              tx,
            },
          );

          // Create checkin items
          const transformedCheckinItems = checkinItems.map((item) => ({
            ...item,
            checkinId: checkin.id,
          }));

          await EventCheckinItemService.create(transformedCheckinItems, { tx });

          // Update transaction checkin status
          await EventTicketTransactionService.update(
            newTransaction.id,
            {
              checkinStatus: TicketTransactionCheckinStatus.COMPLETE,
              checkinQuantity: totalTickets,
            },
            {
              tx,
            },
          );

          // Update event checkin stats using atomic increment
          await EventService.incrementStat(eventFromDb.id, "totalCheckedIn", totalTickets, {
            tx,
          });

          // Emit socket event to organizer and all team members
          try {
            const teamUserIds = await OrganizerMemberService.getUserIdsByOrganizerId(
              metaData.organizerId,
            );
            io.to(`organizer:${metaData.organizerId}`).emit("checkin:updated", {
              organizerId: metaData.organizerId,
              eventId: newTransaction.eventId,
              transactionId: newTransaction.id,
              actionBy: metaData.manualSellSoldBy,
              quantity: totalTickets,
              tickets: cart.tickets.map((ticket) => ({
                id: ticket.ticketId,
                quantity: ticket.quantity,
              })),
              action: "checked_in",
            });

            logger.info("Emitting checkin updated event to organizer", {
              module: "sockets",
              action: "emit:checkin:updated",
              organizerId: metaData.organizerId,
              eventId: newTransaction.eventId,
              transactionId: newTransaction.id,
            });

            for (const userId of teamUserIds) {
              io.to(`user:${userId}`).emit("checkin:updated", {
                organizerId: metaData.organizerId,
                eventId: newTransaction.eventId,
                transactionId: newTransaction.id,
                actionBy: metaData.manualSellSoldBy,
                quantity: totalTickets,
                tickets: cart.tickets.map((ticket) => ({
                  id: ticket.ticketId,
                  quantity: ticket.quantity,
                })),
                action: "checked_in",
              });

              logger.info("Emitting checkin updated event to team member", {
                module: "sockets",
                action: "emit:checkin:updated",
                organizerId: metaData.organizerId,
                eventId: newTransaction.eventId,
                transactionId: newTransaction.id,
              });
            }
          } catch (emitErr) {
            logger.error("Failed to emit checkin event via socket", {
              module: "sockets",
              action: "emit:checkin:updated",
              error: emitErr,
              organizerId: metaData.organizerId,
            });
          }
        }
      }

      // create qrs for the transaction - create one QR record per individual ticket
      const qrRecords = [];
      let qrIndex = 1;
      for (const ticket of cart.tickets) {
        for (let i = 0; i < ticket.quantity; i++) {
          qrRecords.push({
            transactionId: newTransaction.id,
            ticketId: ticket.ticketId,
            cartItemId: ticket.id,
            ticketQuantity: 1,
            isCheckedIn: shouldAutoCheckin,
            checkedInBy: metaData.manualSellSoldBy || null,
            index: qrIndex,
          });
          qrIndex++;
        }
      }

      const qrs = await EventTicketTransactionsQrsService.create(qrRecords, { tx });

      // add sale ref in stripe
      await stripeService.updateConnectedAccountPaymentIntent(stripeIntentId!, {
        metadata: {
          saleReference: saleReference,
        },
      });

      const qrData = {
        transactionId: newTransaction.id,
        organizerId: organizer.id,
        eventId: eventFromDb.id,
        eventSlug: eventFromDb.slug,
        customerId: intentFromDb.customerId || "",
        customerEmail: intentFromDb.customerEmail || "",
        customerFirstName: intentFromDb.customerFirstName,
        customerLastName: intentFromDb.customerLastName ?? undefined,
        tickets: cart.tickets.map((ticket) => {
          // Find all QR records for this cart item
          const qrRecords = qrs.filter((qr) => qr.cartItemId === ticket.id);
          return {
            id: ticket.ticketId,
            name: ticket.name,
            quantity: ticket.quantity,
            qrId: qrRecords[0]?.id, // Use the first QR ID for backward compatibility
            qrIndex: qrRecords[0]?.index,
          };
        }),
        totalTickets: totalTickets,
      };

      // Generate individual ticket QR codes with proper QR ID mapping
      const individualTicketQRs = [];
      let ticketCounter = 1;

      for (const ticket of cart.tickets) {
        const qrRecords = qrs.filter((qr) => qr.cartItemId === ticket.id);
        for (let i = 0; i < ticket.quantity; i++) {
          const qrRecord = qrRecords[i];
          if (qrRecord) {
            individualTicketQRs.push({
              ticketId: ticket.ticketId,
              ticketName: ticket.name,
              ticketIndex: ticketCounter,
              qrId: qrRecord.id,
              qrData: {
                transactionId: newTransaction.id,
                organizerId: organizer.id,
                eventId: eventFromDb.id,
                eventSlug: eventFromDb.slug,
                customerId: intentFromDb.customerId || "",
                customerEmail: intentFromDb.customerEmail || "",
                customerFirstName: intentFromDb.customerFirstName,
                customerLastName: intentFromDb.customerLastName ?? undefined,
                ticketId: ticket.ticketId,
                ticketName: ticket.name,
                ticketIndex: ticketCounter,
                totalTicketsInTransaction: totalTickets,
                qrId: qrRecord.id,
                qrIndex: qrRecord.index,
              },
            });
            ticketCounter++;
          }
        }
      }

      const emailTemplate = await generateTicketPurchaseSuccessTemplate({
        transactionNumber: newTransaction.transactionNumber.toString(),
        saleReference: newTransaction.saleReference || "",
        date: intentFromDb.timezone
          ? formatInTimeZone(newTransaction.createdAt, intentFromDb.timezone, "MM/dd/yyyy")
          : format(newTransaction.createdAt, "MM/dd/yyyy"),
        customerFirstName: newTransaction.customerFirstName,
        customerLastName: newTransaction.customerLastName ?? "",
        event: {
          name: eventFromDb.name || "",
          flyer: eventFromDb.flyer || "",
          startDate: eventFromDb.startDate
            ? formatInTimeZone(eventFromDb.startDate, eventFromDb.timezone || "UTC", "MM/dd/yyyy")
            : "",
          endDate: eventFromDb.endDate
            ? formatInTimeZone(eventFromDb.endDate, eventFromDb.timezone || "UTC", "MM/dd/yyyy")
            : "",
          startTime: eventFromDb.startDate
            ? formatInTimeZone(eventFromDb.startDate, eventFromDb.timezone || "UTC", "hh:mm a")
            : "",
          endTime: eventFromDb.endDate
            ? formatInTimeZone(eventFromDb.endDate, eventFromDb.timezone || "UTC", "hh:mm a")
            : "",
          venue: eventFromDb.venueName ?? "TBA",
        },
        tickets: cart.tickets.map((ticket) => ({
          name: ticket.name,
          quantity: ticket.quantity,
          price: ticket.price / 100,
        })),
        totalQty: totalTickets,
        platformFee: `${getCurrencySignFromCode(newTransaction.currency)}${platformFee / 100}`,
        totalPrice: `${getCurrencySignFromCode(newTransaction.currency)}${(totalAmount + platformFee) / 100}`,
        organizer: {
          // phone: organizer.phone || undefined,
          email: organizer.email || undefined,
        },
        qrData: qrData,
        individualTicketQRs: individualTicketQRs,
      });

      const mailer = new Mailer();
      if (intentFromDb.customerEmail) {
        void mailer.sendMail({
          to: intentFromDb.customerEmail,
          subject: `Your Tickets for ${eventFromDb.name} - Order #${newTransaction.transactionNumber?.toString() ?? ""}`,
          html: emailTemplate.html,
          attachments: emailTemplate.attachments,
          replyTo: organizer.email || undefined,
        });
      }

      if (organizer.email) {
        void mailer.sendMail({
          to: organizer.email,
          subject: `[Partner Copy] Your Tickets for ${eventFromDb.name} - Order #${newTransaction.transactionNumber}`,
          html: emailTemplate.html,
          attachments: emailTemplate.attachments,
          replyTo: organizer.email || undefined,
        });
      }
    });

    return c.json(
      { message: "Event processed successfully", payload: event.data.object },
      StatusCodes.HTTP_200_OK,
    );
  } catch (err) {
    // If there's an error and we haven't already issued a refund, try to issue one
    if (err instanceof HTTPException) {
      // HTTPExceptions are expected errors where we've already handled refunds
      throw err;
    }

    // For unexpected errors, try to issue a refund
    if (stripeIntentId) {
      try {
        await triggerAutomaticRefundFromStripeIntent(
          stripeIntentId,
          "unexpected_error_during_processing",
        );

        logger.audit("Issued refund due to unexpected error", {
          module: "ticket",
          action: "webhook:handleEventTicketIntentSucceeded",
          stripeIntentId,
          error: err,
        });
      } catch (refundError) {
        logger.error("Failed to issue refund after unexpected error", {
          module: "ticket",
          action: "webhook:handleEventTicketIntentSucceeded",
          stripeIntentId,
          originalError: err,
          refundError,
        });
      }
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
