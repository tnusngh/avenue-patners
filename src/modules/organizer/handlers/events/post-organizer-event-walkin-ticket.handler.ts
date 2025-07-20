import factory from "@/lib/factory";
import {
  createEventIdExtractor,
  PermissionGuards,
} from "@/middlewares/enforce-permission.middleware";
import { customZValidator } from "@/middlewares";
import { z } from "zod";
import { REGEX_PATTERNS } from "@/constants/regex-patterns";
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
import { CartStatus, TicketTransactionType, TransactionStatus } from "@/db/schema";
import { OrganizerCustomersService } from "@/db/services/organizer-customers.service";
import { Mailer } from "@/lib/mailer";
import { generateTicketPurchaseSuccessTemplate } from "@/constants/mail-templates";
import { format } from "date-fns";
import { getCurrencySignFromCode } from "@/lib/helpers";
import { OrganizerService } from "@/db/services/organizer.service";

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
        .optional(),
      firstName: z.string({ message: "Please enter first name" }).trim(),
      lastName: z.string().trim().optional(),
      email: z.string().email().trim().optional(),
      phone: z
        .string({ message: "Please enter phone number" })
        .regex(REGEX_PATTERNS.PHONE, {
          message: "Please enter a valid phone number",
        })
        .trim(),
    }),
  ),
  async (c) => {
    const { firstName, phone, eventId, tickets, lastName, email } = c.req.valid("json");
    // Defensive: eventId and tickets must be present for logic to work
    if (!eventId) {
      throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
        res: c.json({ message: "Event id is required" }),
      });
    }
    if (!tickets || !Array.isArray(tickets) || tickets.length === 0) {
      throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
        res: c.json({ message: "At least one ticket is required" }),
      });
    }
    try {
      // Phone is now required, always get or create customer
      const customer =
        (await UserService.getByPhoneNumber(phone)) ?? (await UserService.create(phone, {}))[0];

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
            const isPasswordValid = await import("bcrypt").then(({ compare }) =>
              compare(String(ticketItem.password), String(ticket.password)),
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
          // Use provided price or fallback to ticket price
          const resolvedPrice =
            typeof ticketItem.price === "number" ? ticketItem.price : ticket.price;
          return {
            ticket,
            quantity: ticketItem.quantity,
            price: resolvedPrice,
          };
        }),
      );

      await db.transaction(async (tx) => {
        let organizerCustomer = null;
        if (customer) {
          organizerCustomer = await OrganizerCustomersService.getByCustomerAndOrganizerId(
            customer.id,
            event.organizerId,
          );
          if (organizerCustomer && organizerCustomer.isRestricted) {
            throw new HTTPException(StatusCodes.HTTP_403_FORBIDDEN, {
              res: c.json({ message: "You are not allowed to buy this ticket" }),
            });
          }
          if (!organizerCustomer) {
            organizerCustomer = await OrganizerCustomersService.create({
              organizerId: event.organizerId,
              customerId: customer.id,
              ticketsBought: 0,
              totalTicketAmountSpent: 0,
            });
          }
        }

        // Calculate total amount
        const totalAmount = ticketDetails.reduce((acc, t) => acc + t.price * t.quantity, 0);

        // Create a cart
        const cart = await EventTicketCartService.create(
          {
            customerId: customer.id,
            eventId: event.id,
            organizerId: event.organizerId,
            totalAmount,
            status: CartStatus.PURCHASED,
            currency: "usd", // TODO: Make dynamic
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
            customerId: customer.id,
            eventId: event.id,
            organizerId: event.organizerId,
            totalAmount,
            currency: "usd", // TODO: Make dynamic
            stripeCustomerId: customer.stripeCustomerId ?? null,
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

        const newTransaction = await EventTicketTransactionService.create(
          {
            saleReference,
            currency: paymentIntent.currency,
            transactionType: TicketTransactionType.WALKIN,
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

      return c.json({ message: "Walk-in tickets sold successfully" }, StatusCodes.HTTP_201_CREATED);
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }
      logger.error("Error creating walk-in ticket", {
        module: "organizer",
        action: "handler:postOrganizerEventWalkinTicket",
        userId: c.var.user?.id,
      });
      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
