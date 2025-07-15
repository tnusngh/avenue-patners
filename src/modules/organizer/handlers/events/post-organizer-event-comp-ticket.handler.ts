import factory from "@/lib/factory";
import {
  customZValidator,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  getUserMiddleware,
} from "@/middlewares";
import { z } from "zod";
import { enforceSameOrganizer } from "@/middlewares/enforce-same-organizer.middleware";
import { REGEX_PATTERNS } from "@/constants/regex-patterns";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { UserService } from "@/db/services/user.service";
import { EventService } from "@/db/services/event.service";
import { EventTicketService } from "@/db/services/event-ticket.service";
import { compare } from "bcrypt";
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

export const postOrganizerEventCompTicketHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  customZValidator(
    "param",
    z.object({
      organizerId: z.string().uuid(),
    }),
  ),
  enforceSameOrganizer("params", "organizerId"),
  customZValidator(
    "json",
    z.object({
      eventId: z.string({ message: "Please enter event id" }).uuid("Please enter a valid event id"),
      tickets: z
        .object({
          ticketId: z
            .string({ message: "Please enter ticket id" })
            .uuid("Please enter a valid ticket id"),
          quantity: z.number({ message: "Please enter quantity" }),
          password: z.string().optional(),
        })
        .array(),
      firstName: z.string({ message: "Please enter first name" }).trim(),
      lastName: z.string().trim().optional(),
      email: z.string({ message: "Please enter email" }).email("Please enter a valid email").trim(),
      phone: z
        .string({ message: "Please enter phone number" })
        .regex(REGEX_PATTERNS.PHONE, {
          message: "Please enter a valid phone number",
        })
        .trim(),
    }),
  ),
  async (c) => {
    const { firstName, lastName, email, phone, eventId, tickets } = c.req.valid("json");
    try {
      // get a customer from a phone number
      const customer = await UserService.getByPhoneNumber(phone);

      if (!customer) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "User not found",
            errors: {
              phone: "User with this phone number doesn't exist",
            },
          }),
        });
      }

      const event = await EventService.getById(eventId);

      if (!event || event.deletedAt) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "Event not found",
          }),
        });
      }

      if (!event.isActive) {
        throw new HTTPException(StatusCodes.HTTP_403_FORBIDDEN, {
          res: c.json({
            message: "Event is not active",
          }),
        });
      }

      // Check if a ticket is created for a past event
      if (new Date() > event.endDate) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "You can't book ticket after it's over",
          }),
        });
      }

      const organizer = await OrganizerService.getById(event.organizerId);

      if (!organizer) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "Organizer not found",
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

      await db.transaction(async (tx) => {
        // Check if the organizer has restricted the customer
        const existingCustomer = await OrganizerCustomersService.getByCustomerAndOrganizerId(
          customer.id,
          event.organizerId,
        );

        if (existingCustomer && existingCustomer.isRestricted) {
          throw new HTTPException(StatusCodes.HTTP_403_FORBIDDEN, {
            res: c.json({
              message: "You are not allowed to buy this ticket",
            }),
          });
        }

        if (!existingCustomer) {
          await OrganizerCustomersService.create({
            organizerId: event.organizerId,
            customerId: customer.id,
            ticketsBought: 0,
            totalTicketAmountSpent: 0,
          });
        }

        // Create a cart
        const cart = await EventTicketCartService.create(
          {
            customerId: customer.id,
            eventId: event.id,
            organizerId: event.organizerId,
            totalAmount: 0,
            status: CartStatus.PURCHASED,
            currency: "usd", // TODO: Make this dynamic based on organizer currency
            tickets: ticketDetails.map(({ ticket, quantity }) => ({
              ticketId: ticket.id,
              quantity: quantity,
              price: 0,
              name: ticket.name,
            })),
          },
          {
            tx,
          },
        );

        const paymentIntent = await EventTicketIntentService.create(
          {
            customerId: customer.id,
            eventId: event.id,
            organizerId: event.organizerId,
            totalAmount: 0,
            currency: "usd", // TODO: Make this dynamic based on organizer currency
            stripeCustomerId: customer.stripeCustomerId ?? null,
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
            transactionType: TicketTransactionType.COMP,
            compGivenBy: c.var.user.id,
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

        const totalTickets = tickets.reduce((acc, ticket) => acc + ticket.quantity, 0);

        if (existingCustomer) {
          await OrganizerCustomersService.update(
            existingCustomer.customerId,
            event.organizerId,
            {
              ticketsBought: existingCustomer.ticketsBought + totalTickets,
              lastBoughtAt: new Date(),
            },
            {
              tx,
            },
          );
        }

        const emailTemplate = await generateTicketPurchaseSuccessTemplate({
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
          platformFee: `${getCurrencySignFromCode(newTransaction.currency)}0`,
          totalPrice: `${getCurrencySignFromCode(newTransaction.currency)}0`,
          organizer: {
            phone: organizer.phone,
            email: organizer.email || undefined,
          },
        });

        const mailer = new Mailer();
        mailer.sendMail({
          to: paymentIntent.customerEmail,
          subject: `Your purchase of ${event.name} ticket is successful`,
          html: emailTemplate.html,
          attachments: emailTemplate.attachments,
        });
      });

      return c.json(
        {
          message: "Tickets bought successfully",
        },
        StatusCodes.HTTP_201_CREATED,
      );
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error creating comp ticket", {
        module: "organizer",
        action: "handler:postOrganizerEventCompTicket",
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
