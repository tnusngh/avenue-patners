import factory from "@/lib/factory";
import { enforceAuthMiddleware, customZValidator, getUserMiddleware } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { EventService } from "@/db/services/event.service";
import { EventTicketService } from "@/db/services/event-ticket.service";
import { postEventTicketIntentSchema } from "@/modules/ticket/ticket.schema";
import { compare } from "bcrypt";
import StripeService from "../../../lib/stripe";
import { UserService } from "@/db/services/user.service";
import { EventTicketCartService } from "@/db/services/event-ticket-cart.service";
import { EventTicketIntentService } from "@/db/services/event-ticket-intent.service";
import { OrganizerCustomersService } from "@/db/services/organizer-customers.service";
import { OrganizerService } from "@/db/services/organizer.service";
import { db } from "@/db/connection";
import { EventCounterService } from "@/db/services/event-counter.service";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";
import { TransactionStatus } from "@/db/schema";
import { EventPromoService } from "@/db/services/event-promo.service";
import { Mailer } from "@/lib/mailer";
import { generateTicketPurchaseSuccessTemplate } from "@/constants/mail-templates";
import { format } from "date-fns";
import { getCurrencySignFromCode } from "@/lib/helpers";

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
      const { tickets, eventSlug, email, firstName, lastName, promoCode } = c.req.valid("json");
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

      // Check if the organizer has a stripe account
      if (!event?.organizer?.stripeAccountId || !event?.organizer?.isStripeOnboarded) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Organizer is not onboarded on stripe",
          }),
        });
      }

      // Check if we are booking ticket for past events
      if (new Date() > event.endDate) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "You can't book ticket after it's over",
          }),
        });
      }

      // Check if the organizer has restricted the customer
      const existingCustomer = await OrganizerCustomersService.getByCustomerAndOrganizerId(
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

      // Validate all tickets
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

          const currentQuantity = ticket.quantity - ticket.soldQuantity;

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
            ticketItem.quantity < ticket.minPurchasePower ||
            ticketItem.quantity > ticket.maxPurchasePower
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

          // Check if password is required then verify it
          if (ticket.password) {
            // Check if a password is provided
            if (!ticketItem.password) {
              throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
                res: c.json({
                  message: `Password is required for ${ticket.name}`,
                  errors: {
                    password: "Password is required",
                  },
                }),
              });
            }

            // Check if the password is correct
            const isPasswordValid = await compare(ticketItem.password, ticket.password);

            if (!isPasswordValid) {
              throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
                res: c.json({
                  message: `Invalid password for ${ticket.name}`,
                  errors: {
                    password: "Invalid password",
                  },
                }),
              });
            }
          }

          return {
            ticket,
            quantity: ticketItem.quantity,
          };
        }),
      );

      // If there is no customer, then create a customer. This code is placed after all validations
      // so that we don't do db operations if request is not valid
      if (!existingCustomer) {
        await OrganizerCustomersService.create({
          organizerId: organizer.id,
          customerId: user.id,
          ticketsBought: 0,
          totalTicketAmountSpent: 0,
        });
      }

      // Calculate total price
      let totalBasePrice = 0;
      ticketDetails.forEach(({ ticket, quantity }) => {
        totalBasePrice += ticket.price * quantity;
      });

      // --- Per-ticket promo code validation ---
      // Map to track promoCode usage per ticket
      const promoCodeUsage: Record<string, string[]> = {};
      for (const ticketItem of tickets) {
        if (ticketItem.promoCode) {
          if (!promoCodeUsage[ticketItem.promoCode]) promoCodeUsage[ticketItem.promoCode] = [];
          promoCodeUsage[ticketItem.promoCode].push(ticketItem.ticketId);
        }
      }
      // For each promoCode used, check if it is valid for all associated ticketIds
      for (const [promoCode, ticketIds] of Object.entries(promoCodeUsage)) {
        const promo = await EventPromoService.getPromoByCode(event.id, promoCode);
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
      // --- End per-ticket promo code validation ---

      // Promo code logic
      let promo = null;
      let discountAmount = 0;
      let promoId = null;
      if (promoCode) {
        promo = await EventPromoService.getPromoByCode(event.id, promoCode);
        if (!promo) {
          return c.json({ message: "Invalid promo code" }, StatusCodes.HTTP_400_BAD_REQUEST);
        }
        // Check active, date, maxRedeem, etc.
        const now = new Date();
        if (!promo.isActive)
          return c.json({ message: "Promo is not active" }, StatusCodes.HTTP_400_BAD_REQUEST);
        if (now < promo.startTime || now > promo.endTime)
          return c.json(
            { message: "Promo not in valid time window" },
            StatusCodes.HTTP_400_BAD_REQUEST,
          );
        if (Number(promo.totalRedeemed) >= Number(promo.maxRedeemAmount))
          return c.json({ message: "Promo max redeem reached" }, StatusCodes.HTTP_400_BAD_REQUEST);
        // Check if promo applies to all ticketIds
        const promoTickets = await EventPromoService.getPromoTicketIds(promo.id);
        const promoTicketIds = promoTickets.map((pt: { ticketId: string }) => pt.ticketId);
        const allTicketsValid = tickets.every((t: any) => promoTicketIds.includes(t.ticketId));
        if (!allTicketsValid)
          return c.json(
            { message: "Promo not valid for selected tickets" },
            StatusCodes.HTTP_400_BAD_REQUEST,
          );
        // Calculate discount
        if (promo.discountType === "percent") {
          discountAmount = totalBasePrice * (Number(promo.discountValue) / 100);
        } else {
          discountAmount = Number(promo.discountValue);
        }
        if (discountAmount > totalBasePrice) discountAmount = totalBasePrice;
        promoId = promo.id;
      }

      // Subtract discount from totalBasePrice
      const discountedBasePrice = totalBasePrice - discountAmount;
      const platformFee = discountedBasePrice * 0.09; // 9% platform fee
      const transactionFee = discountedBasePrice > 0 ? 89 : 0;
      const totalPrice = Math.floor(discountedBasePrice + platformFee + transactionFee);

      // Create a cart
      const cart = await EventTicketCartService.create({
        customerId: user.id,
        eventId: event.id,
        organizerId: event.organizerId,
        totalAmount: totalPrice,
        currency: "usd", // TODO: Make this dynamic based on organizer currency
        tickets: ticketDetails.map(({ ticket, quantity }) => ({
          ticketId: ticket.id,
          quantity: quantity,
          price: ticket.price,
          name: ticket.name,
        })),
      });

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
          currency: "usd", // TODO: Make this dynamic based on organizer currency
          applicationFeesAmount: Math.floor(platformFee + transactionFee),
          connectedAccountId: event.organizer.stripeAccountId,
          customerAccountId: user?.stripeCustomerId ?? undefined,
          email: email ?? user.email ?? "",
          description,
          meta: {
            customerName: `${user.firstName ?? firstName} ${user.lastName ?? lastName ?? ""}`,
            customerEmail: email ?? user.email ?? "",
            customerPhoneNumber: user.phoneNumber ?? "",
            eventName: event.name,
            customerId: user.id,
            eventId: event.id,
            eventSlug: event.slug,
            organizerId: event.organizerId,
            cartId: cart.id,
            promoId: promoId ?? "",
            promoCode: promoCode ?? "",
          },
        });

        // Create intent in a database
        await EventTicketIntentService.create({
          customerId: user.id,
          eventId: event.id,
          organizerId: event.organizerId,
          stripeIntentId: paymentIntent.id,
          totalAmount: totalPrice,
          currency: "usd", // TODO: Make this dynamic based on organizer currency
          stripeCustomerId: user.stripeCustomerId,
          cartId: cart.id,
          customerFirstName: firstName,
          customerLastName: lastName,
          customerEmail: email,
          promoId: promoId ?? null,
          promoCode: promoCode ?? null,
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
              totalPrice: totalPrice / 100, // Convert back to dollars
            },
          },
          StatusCodes.HTTP_201_CREATED,
        );
      } else {
        // If these are free tickets, then directly create transaction in DB
        // WARNING: 🚨 If you are working on this logic, make sure it's in sync with webhook-event-ticket-intent-succeeded.handler.ts
        const totalTickets = tickets.reduce((acc, ticket) => acc + ticket.quantity, 0);

        await db.transaction(async (tx) => {
          // Create event ticket intent
          const paymentIntent = await EventTicketIntentService.create(
            {
              customerId: user.id,
              eventId: event.id,
              organizerId: event.organizerId,
              totalAmount: totalPrice,
              currency: "usd", // TODO: Make this dynamic based on organizer currency
              stripeCustomerId: user.stripeCustomerId ?? null,
              cartId: cart.id,
              customerFirstName: firstName,
              customerLastName: lastName,
              customerEmail: email,
              succeededAt: new Date(),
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
              platformFee: 0,
              organizerShare: 0,
              status: TransactionStatus.COMPLETED,
              cartId: cart.id,
              transactionAmount: 0,
              stripeFee: 0,
              receiptUrl: null, // TODO: add a receipt URL here
              netTransactionAmount: 0,
              customerFirstName: paymentIntent.customerFirstName,
              customerLastName: paymentIntent.customerLastName,
              customerEmail: paymentIntent.customerEmail,
            },
            {
              tx,
            },
          );

          // Update ticket quantities
          await Promise.all(
            tickets.map(async (ticket) => {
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
            await EventTicketService.invalidateEventCache(event.slug);
            await EventService.invalidateEventCaches({
              eventSlug: event.slug,
              organizerId: paymentIntent.organizerId,
            });
          } catch (err) {
            logger.warn("Failed to invalidate caches, but tickets were updated successfully", {
              module: "ticket",
              action: "webhook:handleEventTicketIntentSucceeded",
              eventSlug: event.slug,
              error: err,
            });
          }

          // update event total earnings
          await EventService.updateBySlug(
            event.slug,
            {
              stats: {
                totalTicketsSold: (event?.stats?.totalTicketsSold || 0) + totalTickets,
              },
            },
            {
              tx,
            },
          );

          if (existingCustomer) {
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

          const mailer = new Mailer();
          mailer.sendMail({
            to: paymentIntent.customerEmail,
            subject: `Your purchase of ${event.name} ticket is successful`,
            html: generateTicketPurchaseSuccessTemplate({
              orderId: newTransaction.transactionNumber.toString(),
              date: format(newTransaction.createdAt, "dd/MM/yyyy"),
              customerFirstName: newTransaction.customerFirstName,
              customerLastName: newTransaction.customerLastName ?? "",
              event: {
                name: event.name,
                flyer: event.flyer,
                startDate: format(event.startDate, "dd/MM/yyyy"),
                endDate: format(event.endDate, "dd/MM/yyyy"),
                startTime: format(event.startDate, "hh:mm a"),
                endTime: format(event.endDate, "hh:mm a"),
                venue: event.venueName,
              },
              tickets: cart.tickets.map((ticket) => ({
                name: ticket.name,
                quantity: ticket.quantity,
                price: ticket.price / 100,
              })),
              totalQty: totalTickets,
              basePrice: `${getCurrencySignFromCode(newTransaction.currency)}${totalBasePrice / 100}`,
              platformFee: `${getCurrencySignFromCode(newTransaction.currency)}${platformFee / 100}`,
              totalPrice: `${getCurrencySignFromCode(newTransaction.currency)}${totalPrice / 100}`,
              organizer: {
                phone: organizer.phone,
                email: organizer.email,
              },
            }),
          });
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
