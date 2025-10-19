import factory from "@/lib/factory";
import { enforceAuthMiddleware, customZValidator, getUserMiddleware } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { EventService } from "@/db/services/event.service";
import { EventTicketService } from "@/db/services/event-ticket.service";
import { postEventTicketIntentSchema } from "@/modules/ticket/ticket.schema";
import StripeService from "../../../lib/stripe";
import { UserService } from "@/db/services/user.service";
import { EventTicketCartService } from "@/db/services/event-ticket-cart.service";
import { EventTicketIntentService } from "@/db/services/event-ticket-intent.service";
import { OrganizerCustomersService } from "@/db/services/organizer-customers.service";
import { OrganizerService } from "@/db/services/organizer.service";
import { db } from "@/db/connection";
import { EventCounterService } from "@/db/services/event-counter.service";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";
import {
  TransactionStatus,
  CartStatus,
  TicketTransactionType,
  type TrackingLink,
} from "@/db/schema";
import { EventPromoService } from "@/db/services/event-promo.service";
import { EventPromoDiscountType, TicketTransactionPaymentMethod } from "@/db/schema";
import { Mailer } from "@/lib/mailer";
import { generateTicketPurchaseSuccessTemplate } from "@/constants/mail-templates";
import { format } from "date-fns";
import { getCurrencySignFromCode } from "@/lib/helpers";
import { TrackingLinksService } from "../../../db/services/tracking-link.service";
import { formatInTimeZone } from "date-fns-tz";
import { EventTicketTransactionsQrsService } from "../../../db/services/event-ticket-transactions-qr.service";

/**
 * Create payment intent
 *
 * If intent is created for a paid ticket, it will create an intent in stripe but if it's a free ticket
 * then we won't create payment intent on stripe but in our db only.
 */
export const postEventTicketIntentHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  customZValidator("json", postEventTicketIntentSchema),
  async (c) => {
    try {
      const { cartId, eventSlug, email, firstName, lastName, promoCode, trackingLink, timezone } =
        c.req.valid("json");
      const user = c.var.user;

      const event = await EventService.getBySlug(eventSlug, {
        withOrganizer: true,
      });

      // Check if the event is available
      if (!event || event.deletedAt || !event.isActive) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "Event not found",
          }),
        });
      }

      // Check if the organizer still exists in DB
      const organizer = await OrganizerService.getById(event.organizerId);

      if (!organizer || organizer.deletedAt) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "Organizer not found",
          }),
        });
      }

      // Check if we are booking ticket for past events
      // if (new Date() > event.endDate) {
      //   throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
      //     res: c.json({
      //       message: "You can't book ticket after it's over",
      //     }),
      //   });
      // }

      // Check if the organizer has restricted the customer
      let existingCustomer = await OrganizerCustomersService.getByCustomerAndOrganizerId(
        user.id,
        event.organizer.id,
      );

      if (existingCustomer && existingCustomer.isRestricted) {
        throw new HTTPException(StatusCodes.HTTP_403_FORBIDDEN, {
          res: c.json({
            message: "You are not allowed to buy this ticket",
          }),
        });
      }

      // Fetch cart and tickets from cart
      const cart = await EventTicketCartService.getById(cartId);
      if (!cart) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "Cart not found",
          }),
        });
      }

      if (cart.status === CartStatus.PURCHASED) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Cart is already purchased",
          }),
        });
      }

      if (cart.customerId !== user.id) {
        throw new HTTPException(StatusCodes.HTTP_403_FORBIDDEN, {
          res: c.json({
            message: "You are not allowed to use this cart",
          }),
        });
      }
      if (cart.eventId !== event.id) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Cart does not belong to this event",
          }),
        });
      }
      const tickets = cart.tickets;
      if (!tickets || tickets.length === 0) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "No tickets found in cart",
          }),
        });
      }

      // Validate all tickets from cart
      const ticketDetails = await Promise.all(
        tickets.map(async (ticketItem) => {
          const ticket = await EventTicketService.getById(ticketItem.ticketId, {
            eventId: event.id,
          });

          // Check if ticket exists
          if (!ticket || !ticket.isActive) {
            throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
              res: c.json({
                message: `Ticket with id ${ticketItem.ticketId} not found`,
              }),
            });
          }

          const currentQuantity = (ticket.quantity || 0) - (ticket.soldQuantity || 0);

          // Check if the requested amount of ticket is available
          if (currentQuantity < ticketItem.quantity) {
            throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
              res: c.json({
                message: `Requested amount of tickets are not available for ${ticket.name}`,
                errors: {
                  quantity: "Requested amount of tickets are not available",
                },
              }),
            });
          }

          // Check if the quantity is less than max purchase power and greater than min purchase power
          if (
            ticketItem.quantity < (ticket.minPurchasePower || 0) ||
            ticketItem.quantity > (ticket.maxPurchasePower || 0)
          ) {
            throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
              res: c.json({
                message: `Invalid quantity for ${ticket.name}`,
                errors: {
                  quantity: `Quantity must be between ${ticket.minPurchasePower} and ${ticket.maxPurchasePower}`,
                },
              }),
            });
          }

          // No need to validate password here; already validated at cart creation
          return {
            ticket,
            quantity: ticketItem.quantity,
          };
        }),
      );

      // If there is no customer, then create a customer. This code is placed after all validations
      // so that we don't do db operations if request is not valid
      if (!existingCustomer) {
        existingCustomer = await OrganizerCustomersService.create({
          organizerId: organizer.id,
          customerId: user.id,
          ticketsBought: 0,
          totalTicketAmountSpent: 0,
        });
      }

      let existingTrackingLink: TrackingLink | null = null;
      if (trackingLink) {
        const existingLink = await TrackingLinksService.getByEventIdAndLink(event.id, trackingLink);
        if (existingLink) {
          existingTrackingLink = existingLink;
        }
      }

      // Calculate total price
      let totalBasePrice = 0;
      ticketDetails.forEach(({ ticket, quantity }) => {
        totalBasePrice += (ticket.price || 0) * quantity;
      });

      // Promo code verification and discount calculation
      let discountAmount = 0;
      let promoId = null;
      let validatedPromo = null;

      if (promoCode) {
        // First, check if there are any originally paid tickets (price > 0)
        const originallyPaidTickets = ticketDetails.filter(({ ticket }) => (ticket.price || 0) > 0);
        const originallyFreeTickets = ticketDetails.filter(
          ({ ticket }) => (ticket.price || 0) === 0,
        );

        // If only originally free tickets are selected with promo code
        if (originallyPaidTickets.length === 0 && originallyFreeTickets.length > 0) {
          return c.json(
            {
              message: "Promo code not applicable on free tickets.",
            },
            StatusCodes.HTTP_400_BAD_REQUEST,
          );
        }

        // Get all ticket IDs for verification
        const allTicketIds = tickets.map((t) => t.ticketId);

        // Use the centralized verification function
        const verification = await EventPromoService.verifyPromoCode(
          event.id,
          promoCode,
          allTicketIds,
        );

        if (!verification.valid) {
          return c.json(
            {
              message: verification.reason,
              invalidTickets: verification.invalidTickets,
            },
            StatusCodes.HTTP_400_BAD_REQUEST,
          );
        }

        validatedPromo = verification.promo!;
        promoId = validatedPromo.id;

        // Calculate discount amount
        if (validatedPromo.discountType === EventPromoDiscountType.PERCENT) {
          discountAmount = totalBasePrice * (validatedPromo.discountValue / 100);
        } else {
          discountAmount = validatedPromo.discountValue;
        }

        // Cap discount to total base price
        if (discountAmount > totalBasePrice) {
          discountAmount = totalBasePrice;
        }
      }

      // Subtract discount from totalBasePrice
      const discountedBasePrice = totalBasePrice - discountAmount;

      // Calculate paid tickets count (only count tickets that have a price > 0)
      const paidTicketsCount = ticketDetails.reduce((acc, { ticket, quantity }) => {
        return acc + ((ticket.price || 0) > 0 ? quantity : 0);
      }, 0);

      // Check if there are any originally paid tickets (for platform fee calculation)
      const hasPaidTickets = paidTicketsCount > 0;

      let platformFee = 0;
      let transactionFee = 0;

      // If a promo code fully discounts the payable amount, we should not charge any fees.
      const isFullyDiscountedByPromo =
        !!promoCode && totalBasePrice > 0 && discountedBasePrice === 0;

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

      const totalPrice = Math.floor(discountedBasePrice + platformFee);

      // Cart is already created, so skip cart creation here

      if (totalPrice > 0) {
        const stripeService = new StripeService();

        // If a customer account id is not provided, create a new one
        if (!user.stripeCustomerId) {
          const newStripeCustomer = await stripeService.createCustomerId(user.id, {
            email: user.email || email,
            name: `${user.firstName || firstName} ${user.lastName || lastName}`,
            phoneNumber: user.phoneNumber,
          });

          if (!newStripeCustomer) {
            throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
              res: c.json({
                message: "Error creating stripe customer",
              }),
            });
          }

          // update user with new stripe customer id in memory
          user.stripeCustomerId = newStripeCustomer;

          // update user with new stripe customer id in db
          await UserService.update(user.id, {
            stripeCustomerId: newStripeCustomer,
            firstName: user.firstName || firstName,
            lastName: user.lastName || lastName,
            email: user.email || email,
          });
        }

        // Create a payment intent on stripe
        // Build description like: Premium X 5, Early-bird X 10 for event EventName
        const ticketDescription = ticketDetails
          .map(({ ticket, quantity }) => `${ticket.name} X ${quantity}`)
          .join(", ");
        const description = `${ticketDescription} for event ${event.name}`;

        const paymentIntent = await stripeService.createConnectedAccountPaymentIntent({
          amount: totalPrice,
          currency: organizer.currency, // Use organizer's currency
          applicationFeesAmount: Math.floor(platformFee),
          connectedAccountId: event.organizer.stripeAccountId,
          customerAccountId: user?.stripeCustomerId ?? undefined,
          email: email ?? user.email ?? "",
          paymentMethodTypes: ["card"],
          description,
          meta: {
            customerName: `${user.firstName ?? firstName} ${user.lastName ?? lastName ?? ""}`,
            customerEmail: email ?? user.email ?? "",
            customerPhoneNumber: user.phoneNumber ?? "",
            eventName: event.name || "",
            customerId: user.id,
            eventId: event.id,
            eventSlug: event.slug,
            organizerId: event.organizerId,
            cartId: cart.id,
            promoId: promoId ?? "",
            promoCode: promoCode ?? "",
          },
        });
        
        logger.info("customer account id", {
          module: "ticket",
          action: "handler:postEventTicketIntentHandler",
          customerAccountId: user?.stripeCustomerId ?? undefined,
        });

        let ephemeralKey = null;
        if (user?.stripeCustomerId) {
          try {
            ephemeralKey = await stripeService.createEphemeralKey({
              customerAccountId: user.stripeCustomerId,
            });
          } catch (ephemeralKeyError: any) {
            logger.error("Failed to create ephemeral key:", {
              module: "ticket",
              action: "handler:postEventTicketIntentHandler:createEphemeralKey",
              error: ephemeralKeyError?.message || ephemeralKeyError,
              errorCode: ephemeralKeyError?.code,
              customerId: user.stripeCustomerId,
            });
            // Continue without ephemeral key - the payment can still work
            ephemeralKey = null;
          }
        }

        // Create intent in a database
        await EventTicketIntentService.create({
          customerId: user.id,
          eventId: event.id,
          organizerId: event.organizerId,
          stripeIntentId: paymentIntent.id,
          totalAmount: totalPrice,
          currency: organizer.currency, // Use organizer's currency
          stripeCustomerId: user.stripeCustomerId,
          cartId: cart.id,
          customerFirstName: firstName,
          customerLastName: lastName,
          customerEmail: email,
          promoId: promoId ?? null,
          promoCode: promoCode ?? null,
          trackingLinkId: existingTrackingLink?.id ?? null,
          timezone,
        });

        logger.info("Payment intent created successfully", {
          module: "ticket",
          action: "handler:postEventTicketIntentHandler",
          userId: user.id,
          eventId: event.id,
          paymentIntentId: paymentIntent.id,
          organizerId: event.organizerId,
          cartId: cart.id,
        });

        return c.json(
          {
            message: "Payment intent created successfully",
            payload: {
              clientSecret: paymentIntent.client_secret,
              paymentIntentId: paymentIntent.id,
              totalPrice: totalPrice,
              ephemeralKey: ephemeralKey?.secret || null,
              customerAccountId: user.stripeCustomerId,
            },
          },
          StatusCodes.HTTP_201_CREATED,
        );
      } else {
        // If these are free tickets, then directly create transaction in DB
        // WARNING: 🚨 If you are working on this logic, make sure it's in sync with webhook-event-ticket-intent-succeeded.handler.ts
        const totalTickets = tickets.reduce((acc, ticket) => acc + ticket.quantity, 0);

        // Update user profile with provided details for free tickets
        if (firstName || lastName || email) {
          await UserService.update(user.id, {
            firstName: user.firstName || firstName,
            lastName: user.lastName || lastName,
            email: user.email || email,
            updatedAt: new Date(),
          });
        }

        await db.transaction(async (tx) => {
          // Create event ticket intent
          const paymentIntent = await EventTicketIntentService.create(
            {
              customerId: user.id,
              eventId: event.id,
              organizerId: event.organizerId,
              totalAmount: totalPrice,
              currency: organizer.currency, // Use organizer's currency
              stripeCustomerId: user.stripeCustomerId ?? null,
              cartId: cart.id,
              customerFirstName: firstName,
              customerLastName: lastName,
              customerEmail: email,
              promoId: promoId ?? null,
              promoCode: promoCode ?? null,
              succeededAt: new Date(),
              trackingLinkId: existingTrackingLink?.id ?? null,
              timezone,
            },
            {
              tx,
            },
          );

          const saleReference = await EventCounterService.generateSaleReference(
            paymentIntent.eventId,
          );

          const newTransaction = await EventTicketTransactionService.create(
            {
              saleReference: saleReference,
              currency: paymentIntent.currency,
              customerId: paymentIntent.customerId,
              eventId: paymentIntent.eventId,
              intentId: paymentIntent.id,
              organizerId: paymentIntent.organizerId,
              transactionType: TicketTransactionType.ONLINE,
              paymentMethod: TicketTransactionPaymentMethod.CARD,
              platformFee: 0,
              organizerShare: 0,
              organizerShareWithoutPromo: totalBasePrice,
              status: TransactionStatus.COMPLETED,
              cartId: cart.id,
              transactionAmount: 0,
              stripeFee: 0,
              receiptUrl: null, // TODO: add a receipt URL here
              netTransactionAmount: 0,
              customerFirstName: paymentIntent.customerFirstName,
              customerLastName: paymentIntent.customerLastName,
              customerEmail: paymentIntent.customerEmail,
              promoId: paymentIntent.promoId,
              promoCode: paymentIntent.promoCode,
              trackingLinkId: existingTrackingLink?.id ?? null,
            },
            {
              tx,
            },
          );

          // Mark cart as purchased
          await EventTicketCartService.update(cart.id, { status: CartStatus.PURCHASED }, { tx });

          // Update ticket quantities
          await Promise.all(
            tickets.map(async (ticket) => {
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

          // Update promo stats if promo was used
          if (promoId && validatedPromo) {
            // Use atomic increment for promo stats
            await EventPromoService.incrementStat(promoId, "totalRedeemed", discountedBasePrice, {
              tx,
            });
            await EventPromoService.incrementStat(promoId, "timesUsed", paidTicketsCount, { tx });
          }

          // Update event and organizer stats using atomic increment
          await EventService.incrementStat(event.id, "totalTicketsSold", totalTickets, { tx });
          await OrganizerService.incrementStat(organizer.id, "totalTicketsSold", totalTickets, {
            tx,
          });

          if (trackingLink && existingTrackingLink) {
            // Use atomic increment for tracking link stats
            await TrackingLinksService.incrementStat(
              existingTrackingLink.id,
              "totalTicketsSold",
              totalTickets,
              { tx },
            );
            // Note: Free tickets have 0 revenue, so no revenue increment needed
          }

          if (existingCustomer && existingCustomer.customerId) {
            await OrganizerCustomersService.update(
              existingCustomer.customerId,
              organizer.id,
              {
                ticketsBought: existingCustomer.ticketsBought + totalTickets,
                lastBoughtAt: new Date(),
              },
              {
                tx,
              },
            );
          }

          // Create QR records for the transaction - create one QR record per individual ticket
          const qrRecords = [];
          let qrIndex = 1;
          for (const ticket of cart.tickets) {
            for (let i = 0; i < ticket.quantity; i++) {
              qrRecords.push({
                transactionId: newTransaction.id,
                ticketId: ticket.ticketId,
                cartItemId: ticket.id,
                ticketQuantity: 1,
                isCheckedIn: false,
                isAllowedToCheckin: true,
                index: qrIndex,
              });
              qrIndex++;
            }
          }

          const qrs = await EventTicketTransactionsQrsService.create(qrRecords, { tx });

          const emailTemplate = await generateTicketPurchaseSuccessTemplate({
            transactionNumber: newTransaction.transactionNumber?.toString() ?? "",
            saleReference: newTransaction.saleReference || "",
            date: timezone
              ? formatInTimeZone(newTransaction.createdAt, timezone, "MM/dd/yyyy")
              : format(newTransaction.createdAt, "MM/dd/yyyy"),
            customerFirstName: newTransaction.customerFirstName,
            customerLastName: newTransaction.customerLastName ?? "",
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
            tickets: cart.tickets.map((ticket) => ({
              name: ticket.name,
              quantity: ticket.quantity,
              price: ticket.price / 100,
            })),
            totalQty: totalTickets,
            platformFee: `${getCurrencySignFromCode(newTransaction.currency)}${platformFee / 100}`,
            totalPrice: `${getCurrencySignFromCode(newTransaction.currency)}${(totalPrice + platformFee) / 100}`,
            organizer: {
              // phone: organizer.phone || undefined,
              email: organizer.email || undefined,
            },
            qrData: {
              transactionId: newTransaction.id,
              organizerId: newTransaction.organizerId,
              eventId: newTransaction.eventId,
              eventSlug: event.slug,
              customerId: newTransaction.customerId || "",
              customerEmail: newTransaction.customerEmail || "",
              customerFirstName: newTransaction.customerFirstName,
              customerLastName: newTransaction.customerLastName || undefined,
              tickets:
                cart?.tickets.map((ticket) => {
                  // Find all QR records for this cart item
                  const qrRecords = qrs.filter((qr) => qr.cartItemId === ticket.id);
                  return {
                    id: ticket.ticketId,
                    name: ticket.name,
                    quantity: ticket.quantity,
                    qrId: qrRecords[0]?.id, // Use the first QR ID for backward compatibility
                    qrIndex: qrRecords[0]?.index, // Include QR index
                  };
                }) || [],
              totalTickets: totalTickets,
            },
            individualTicketQRs: (() => {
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
                        organizerId: newTransaction.organizerId,
                        eventId: newTransaction.eventId,
                        eventSlug: event.slug,
                        customerId: newTransaction.customerId || "",
                        customerEmail: newTransaction.customerEmail || "",
                        customerFirstName: newTransaction.customerFirstName,
                        customerLastName: newTransaction.customerLastName || undefined,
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

              return individualTicketQRs;
            })(),
          });

          const mailer = new Mailer();

          if (paymentIntent.customerEmail) {
            void mailer.sendMail({
              to: paymentIntent.customerEmail,
              subject: `Your Tickets for ${event.name} - Order #${newTransaction.transactionNumber?.toString() ?? ""}`,
              html: emailTemplate.html,
              attachments: emailTemplate.attachments,
              replyTo: organizer.email || undefined,
            });
          }

          if (organizer.email) {
            void mailer.sendMail({
              to: organizer.email,
              subject: `[Partner Copy] Your Tickets for ${event.name} - Order #${newTransaction.transactionNumber}`,
              html: emailTemplate.html,
              attachments: emailTemplate.attachments,
              replyTo: organizer.email || undefined,
            });
          }
        });

        return c.json(
          {
            message: "Tickets bought successfully",
          },
          StatusCodes.HTTP_201_CREATED,
        );
      }
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error buying event ticket", {
        module: "ticket",
        action: "handler:postBuyEventTicketsHandler",
        error: err,
        userId: c.var.user.id,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
