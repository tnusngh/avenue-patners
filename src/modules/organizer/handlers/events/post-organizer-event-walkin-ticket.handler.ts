import factory from "@/lib/factory";
import {
  createEventIdExtractor,
  PermissionGuards,
} from "@/middlewares/enforce-permission.middleware";
import { customZValidator } from "@/middlewares";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { UserService } from "@/db/services/user.service";
import { EventService } from "@/db/services/event.service";
import { EventTicketService } from "@/db/services/event-ticket.service";
import { EventTicketCartService } from "@/db/services/event-ticket-cart.service";
import { db } from "@/db/connection";
import { EventCounterService } from "@/db/services/event-counter.service";
import { EventTicketIntentService } from "@/db/services/event-ticket-intent.service";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";
import {
  CartStatus,
  TicketTransactionType,
  TransactionStatus,
  TicketTransactionPaymentMethod,
} from "@/db/schema";
import { OrganizerCustomersService } from "@/db/services/organizer-customers.service";
import { Mailer } from "@/lib/mailer";
import { generateTicketPurchaseSuccessTemplate } from "@/constants/mail-templates";
import { format } from "date-fns";
import { getCurrencySignFromCode } from "@/lib/helpers";
import { OrganizerService } from "@/db/services/organizer.service";
import { compare } from "bcrypt";
import StripeService from "@/lib/stripe";

// Payment method enum for the API
enum PaymentMethod {
  COMP = "comp",
  CASH = "cash",
  CARD = "card",
  TAP_TO_PAY = "tap_to_pay",
}

export const postOrganizerEventWalkinTicketHandler = factory.createHandlers(
  PermissionGuards.events.tickets.walkin({
    getEventId: createEventIdExtractor("body"),
  }),
  customZValidator(
    "json",
    z.object({
      eventId: z.string({ message: "Please enter event id" }).uuid("Please enter a valid event id"),
      tickets: z
        .object({
          ticketId: z
            .string({ message: "Please enter ticket id" })
            .uuid("Please enter a valid ticket id"),
          quantity: z.number({ message: "Please enter quantity" }).min(1, {
            message: "Quantity must be at least 1",
          }),
          password: z.string().optional(),
          price: z.number().optional(),
        })
        .array()
        .min(1, "At least one ticket is required"),
      firstName: z.string({ message: "Please enter first name" }).trim(),
      lastName: z.string().trim().optional(),
      email: z.string().email().trim().optional(),
      phone: z.string().trim().optional(),
      paymentMethod: z.nativeEnum(PaymentMethod, {
        message: "Valid payment methods are: comp, cash, card, tap_to_pay",
      }),
    }),
  ),
  async (c) => {
    const { firstName, phone, eventId, tickets, lastName, email, paymentMethod } =
      c.req.valid("json");

    try {
      // Get or create customer (phone is optional for comp tickets)
      let customer = null;
      if (phone) {
        customer = await UserService.getByPhoneNumber(phone);
        if (!customer) {
          // Create customer if not found for any payment method
          customer = (await UserService.create(phone, {}))[0];
        }
      }

      const event = await EventService.getById(eventId);
      if (!event || event.deletedAt) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "Event not found" }),
        });
      }
      if (!event.isActive) {
        throw new HTTPException(StatusCodes.HTTP_403_FORBIDDEN, {
          res: c.json({ message: "Event is not active" }),
        });
      }
      if (new Date() > event.endDate) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({ message: "You can't book ticket after it's over" }),
        });
      }

      const organizer = await OrganizerService.getById(event.organizerId);
      if (!organizer) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "Organizer not found" }),
        });
      }

      // For card payments, check if organizer is stripe onboarded
      if (paymentMethod === PaymentMethod.CARD) {
        if (!organizer.stripeAccountId || !organizer.isStripeOnboarded) {
          throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
            res: c.json({
              message: "Organizer is not onboarded on stripe for card payments",
            }),
          });
        }
      }

      // Validate all tickets and resolve price
      const ticketDetails = await Promise.all(
        tickets.map(async (ticketItem) => {
          const ticket = await EventTicketService.getById(ticketItem.ticketId, {
            eventId: event.id,
          });
          if (!ticket || !ticket.isActive) {
            throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
              res: c.json({ message: `Ticket with id ${ticketItem.ticketId} not found` }),
            });
          }
          const currentQuantity = ticket.quantity - ticket.soldQuantity;
          if (currentQuantity < ticketItem.quantity) {
            throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
              res: c.json({
                message: `Requested amount of tickets are not available for ${ticket.name}`,
                errors: { quantity: "Requested amount of tickets are not available" },
              }),
            });
          }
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
          if (ticket.password) {
            if (!ticketItem.password) {
              throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
                res: c.json({
                  message: `Password is required for ${ticket.name}`,
                  errors: { password: "Password is required" },
                }),
              });
            }
            const isPasswordValid = await compare(
              String(ticketItem.password),
              String(ticket.password),
            );
            if (!isPasswordValid) {
              throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
                res: c.json({
                  message: `Invalid password for ${ticket.name}`,
                  errors: { password: "Invalid password" },
                }),
              });
            }
          }

          // For comp tickets, price is always 0
          // For other payment methods, use provided price or fallback to ticket price
          const resolvedPrice =
            paymentMethod === PaymentMethod.COMP
              ? 0
              : typeof ticketItem.price === "number"
                ? ticketItem.price
                : ticket.price;

          return {
            ticket,
            quantity: ticketItem.quantity,
            price: resolvedPrice,
          };
        }),
      );

      // Calculate total amount
      const totalAmount = ticketDetails.reduce((acc, t) => acc + t.price * t.quantity, 0);

      // For card payments, create Stripe payment intent
      if (paymentMethod === PaymentMethod.CARD || paymentMethod === PaymentMethod.TAP_TO_PAY) {
        const stripeService = new StripeService();

        // Create or get customer for Stripe
        let stripeCustomerId = customer?.stripeCustomerId;
        if (!stripeCustomerId && customer) {
          const newStripeCustomer = await stripeService.createCustomerId(customer.id, {
            email: customer.email || email || "",
            name: `${customer.firstName || firstName} ${customer.lastName || lastName || ""}`,
            phoneNumber: customer.phoneNumber,
          });
          if (newStripeCustomer) {
            stripeCustomerId = newStripeCustomer;
            await UserService.update(customer.id, {
              stripeCustomerId: newStripeCustomer,
            });
          }
        }

        // Build description for Stripe
        const ticketDescription = ticketDetails
          .map(({ ticket, quantity }) => `${ticket.name} X ${quantity}`)
          .join(", ");
        const description = `${ticketDescription} for event ${event.name}`;

        // Calculate application fees for walkin card payments
        const platformFee = Math.floor(totalAmount * 0.09); // 9% platform fee
        const transactionFee = totalAmount > 0 ? 89 : 0; // $0.89 transaction fee
        const applicationFeesAmount = platformFee + transactionFee;

        // Create a cart for the walkin card payment
        const cart = await EventTicketCartService.create({
          customerId: customer?.id || null,
          eventId: event.id,
          organizerId: event.organizerId,
          totalAmount,
          status: CartStatus.PURCHASED,
          currency: organizer.currency ?? "usd",
          tickets: ticketDetails.map(({ ticket, quantity, price }) => ({
            ticketId: ticket.id,
            quantity,
            price,
            name: ticket.name,
          })),
        });

        // Create Stripe payment intent first
        const paymentIntent = await stripeService.createConnectedAccountPaymentIntent({
          amount: totalAmount,
          currency: organizer.currency ?? "usd",
          applicationFeesAmount: applicationFeesAmount,
          connectedAccountId: organizer.stripeAccountId,
          customerAccountId: stripeCustomerId || undefined,
          email: email || customer?.email || undefined,
          paymentMethodTypes:
            paymentMethod === PaymentMethod.TAP_TO_PAY ? ["card_present"] : undefined,
          description,
          meta: {
            customerName: `${firstName} ${lastName || ""}`,
            customerEmail: email || customer?.email || "",
            customerPhoneNumber: (customer?.phoneNumber || phone || "").toString(),
            eventName: event.name,
            customerId: customer?.id || "",
            eventId: event.id,
            eventSlug: event.slug,
            organizerId: event.organizerId,
            paymentMethod: "walkin_card",
            walkinSoldBy: c.var.user?.id || "",
          },
        });

        let terminalConnectionToken: string | null = null;

        if (paymentMethod === PaymentMethod.TAP_TO_PAY) {
          terminalConnectionToken = (await stripeService.createTerminalConnectionToken()).secret;
        }

        // Create intent in database with the Stripe intent ID
        await EventTicketIntentService.create({
          customerId: customer?.id || null,
          eventId: event.id,
          organizerId: event.organizerId,
          stripeIntentId: paymentIntent.id,
          totalAmount,
          currency: organizer.currency ?? "usd",
          stripeCustomerId: customer?.stripeCustomerId ?? null,
          cartId: cart.id,
          customerFirstName: firstName,
          customerLastName: lastName ?? null,
          customerEmail: email ?? null,
        });

        return c.json(
          {
            message: "Payment intent created successfully",
            payload: {
              clientSecret: paymentIntent.client_secret,
              paymentIntentId: paymentIntent.id,
              terminalConnectionToken,
            },
          },
          StatusCodes.HTTP_201_CREATED,
        );
      }

      // For comp and cash payments, create transaction immediately
      await db.transaction(async (tx) => {
        let organizerCustomer = null;
        if (customer) {
          organizerCustomer = await OrganizerCustomersService.getByCustomerAndOrganizerId(
            customer.id,
            event.organizerId,
          );
          if (!organizerCustomer) {
            organizerCustomer = await OrganizerCustomersService.create(
              {
                organizerId: event.organizerId,
                customerId: customer.id,
                ticketsBought: 0,
                totalTicketAmountSpent: 0,
              },
              {
                tx,
              },
            );
          }
        }

        // Create a cart
        const cart = await EventTicketCartService.create(
          {
            customerId: customer?.id || null,
            eventId: event.id,
            organizerId: event.organizerId,
            totalAmount,
            status: CartStatus.PURCHASED,
            currency: organizer.currency || "usd",
            tickets: ticketDetails.map(({ ticket, quantity, price }) => ({
              ticketId: ticket.id,
              quantity,
              price,
              name: ticket.name,
            })),
          },
          { tx },
        );

        // Create payment intent
        const paymentIntent = await EventTicketIntentService.create(
          {
            customerId: customer?.id || null,
            eventId: event.id,
            organizerId: event.organizerId,
            totalAmount,
            currency: organizer.currency || "usd",
            stripeCustomerId: customer?.stripeCustomerId ?? null,
            cartId: cart.id,
            customerFirstName: firstName,
            customerLastName: lastName ?? null,
            customerEmail: email ?? null,
            succeededAt: new Date(),
          },
          { tx },
        );

        const saleReference = await EventCounterService.generateSaleReference(
          paymentIntent.eventId,
        );

        // Determine transaction type and payment method
        const transactionType =
          paymentMethod === PaymentMethod.COMP
            ? TicketTransactionType.COMP
            : TicketTransactionType.WALKIN;

        const dbPaymentMethod =
          paymentMethod === PaymentMethod.COMP
            ? TicketTransactionPaymentMethod.CASH // Use CASH for comp
            : paymentMethod === PaymentMethod.CASH
              ? TicketTransactionPaymentMethod.CASH
              : TicketTransactionPaymentMethod.CARD;

        const newTransaction = await EventTicketTransactionService.create(
          {
            saleReference,
            currency: paymentIntent.currency,
            transactionType,
            paymentMethod: dbPaymentMethod,
            walkinSoldBy: c.var.user?.id ?? null,
            customerId: paymentIntent.customerId,
            eventId: paymentIntent.eventId,
            intentId: paymentIntent.id,
            organizerId: paymentIntent.organizerId,
            platformFee: 0,
            organizerShare: totalAmount,
            status: TransactionStatus.COMPLETED,
            cartId: cart.id,
            transactionAmount: totalAmount,
            stripeFee: 0,
            receiptUrl: null,
            netTransactionAmount: totalAmount,
            customerFirstName: paymentIntent.customerFirstName,
            customerLastName: paymentIntent.customerLastName,
            customerEmail: paymentIntent.customerEmail ?? "",
          },
          { tx },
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
              { tx },
            );
          }),
        );

        // Invalidate event cache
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

        // Update organizer customer stats
        if (organizerCustomer) {
          const totalTickets = tickets.reduce((acc, ticket) => acc + ticket.quantity, 0);
          await OrganizerCustomersService.update(
            organizerCustomer.customerId,
            event.organizerId,
            {
              ticketsBought: organizerCustomer.ticketsBought + totalTickets,
              lastBoughtAt: new Date(),
              totalTicketAmountSpent: (organizerCustomer.totalTicketAmountSpent ?? 0) + totalAmount,
            },
            { tx },
          );
        }

        // Send confirmation email if email is provided
        if (email) {
          const emailTemplate = await generateTicketPurchaseSuccessTemplate({
            orderId: newTransaction.transactionNumber?.toString() ?? "",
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
            totalQty: tickets.reduce((acc, ticket) => acc + ticket.quantity, 0),
            platformFee: `${getCurrencySignFromCode(newTransaction.currency)}0`,
            totalPrice: `${getCurrencySignFromCode(newTransaction.currency)}${totalAmount / 100}`,
            organizer: {
              phone: organizer.phone,
              email: organizer.email || undefined,
            },
          });
          const mailer = new Mailer();
          mailer.sendMail({
            to: paymentIntent.customerEmail ?? "",
            subject: `Your purchase of ${event.name} ticket is successful`,
            html: emailTemplate.html,
            attachments: emailTemplate.attachments,
          });
        }
      });

      const successMessage =
        paymentMethod === PaymentMethod.COMP
          ? "Comp tickets issued successfully"
          : paymentMethod === PaymentMethod.CASH
            ? "Cash tickets sold successfully"
            : "Tickets processed successfully";

      return c.json({ message: successMessage }, StatusCodes.HTTP_201_CREATED);
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error creating walkin ticket", {
        module: "organizer",
        action: "handler:postOrganizerEventWalkinTicket",
        userId: c.var.user?.id,
        paymentMethod,
      });
      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
