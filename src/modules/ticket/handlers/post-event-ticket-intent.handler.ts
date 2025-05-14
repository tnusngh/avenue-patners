import factory from "@/lib/factory";
import { authMiddleware, customZValidator } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { EventService } from "@/db/services/event.service";
import { EventTicketService } from "@/db/services/event-ticket.service";
import { postEventTicketIntentSchema } from "@/modules/ticket/ticket.schema";
import { compare } from "bcrypt";
import StripeService from "../../../lib/stripe";
import { UserService } from "../../../db/services/user.service";
import { EventTicketIntentService } from "../../../db/services/event-ticket-intent.service";

export const postEventTicketIntentHandler = factory.createHandlers(
  authMiddleware,
  customZValidator("json", postEventTicketIntentSchema),
  async (c) => {
    try {
      const { quantity, password, eventSlug, ticketId, email, name, phoneNumber } =
        c.req.valid("json");
      const user = c.var.user;

      const event = await EventService.getBySlug(eventSlug, {
        withOrganizer: true,
      });

      // Check if event is available
      if (!event) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "Event not found",
          }),
        });
      }

      // Check if organizer has stripe account
      if (!event?.organizer?.stripeAccountId || !event?.organizer?.isStripeOnboarded) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Organizer is not onboarded on stripe",
          }),
        });
      }

      // Check if event is active
      if (!event.isActive) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Event is no longer active",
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

      const ticket = await EventTicketService.getById(ticketId, {
        eventId: event.id,
      });

      // Check if ticket exists
      if (!ticket) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "Ticket not found",
          }),
        });
      }

      // Check if the requested amount of ticket is available
      if (ticket.currentQuantity < quantity) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Requested amount of ticket are not available",
            errors: {
              quantity: "Requested amount of ticket are not available",
            },
          }),
        });
      }

      // Check if quantity is less than max purchase power and greater than min purchase power
      if (quantity < ticket.minPurchasePower || quantity > ticket.maxPurchasePower) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Invalid quantity",
            errors: {
              quantity: `Quantity must be between ${ticket.minPurchasePower} and ${ticket.maxPurchasePower}`,
            },
          }),
        });
      }

      // Check if password is required then verify it
      if (ticket.password) {
        // Check if password is provided
        if (!password) {
          throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
            res: c.json({
              message: "Password is required",
              errors: {
                password: "Password is required",
              },
            }),
          });
        }

        // Check if password is correct
        const isPasswordValid = await compare(password, ticket.password);

        if (!isPasswordValid) {
          throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
            res: c.json({
              message: "Invalid password",
              errors: {
                password: "Invalid password",
              },
            }),
          });
        }
      }

      const stripeService = new StripeService();

      // Calculate total price
      const baseTicketPrice = ticket.price * quantity * 100; // Convert to cents
      const platformFee = baseTicketPrice * 0.09; // 9% platform fee
      const transactionFee = 89; // $0.89 transaction fee
      const totalPrice = Math.floor(baseTicketPrice + platformFee + transactionFee);

      // If customer account id is not provided, create a new one
      if (!user.stripeCustomerId) {
        const newStripeCustomer = await stripeService.createCustomerId(user.id, {
          email: email ?? user.email,
          name: name ?? `${user.firstName} ${user.lastName}`,
          phoneNumber: phoneNumber ?? user.phoneNumber,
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
        });
      }

      // Create a payment intent on stripe
      const paymentIntent = await stripeService.createConnectedAccountPaymentIntent({
        amount: totalPrice,
        currency: "usd", // TODO: Make this dynamic based on organizer currency
        applicationFeesAmount: Math.floor(platformFee + transactionFee),
        connectedAccountId: event.organizer.stripeAccountId,
        customerAccountId: user?.stripeCustomerId ?? undefined,
        email: email ?? user.email,
        description: `Event ticket for ${event.eventName} - ${ticket.name} x ${quantity}`,
        meta: {
          customerName: name ?? `${user.firstName} ${user.lastName}`,
          customerEmail: email ?? user.email,
          customerPhoneNumber: phoneNumber ?? user.phoneNumber,
          eventName: event.eventName,
          customerId: user.id,
          eventId: event.id,
          eventSlug: event.eventSlug,
          organizerId: event.organizerId,
          ticketId: ticket.id,
          ticketQuantity: quantity.toString(),
          ticketPrice: ticket.price.toString(),
        },
      });

      // Create a new event ticket intent
      await EventTicketIntentService.create({
        customerId: user.id,
        eventId: event.id,
        ticketId: ticket.id,
        organizerId: event.organizerId,
        stripeIntentId: paymentIntent.id,
        ticketQuantity: quantity,
        totalAmount: totalPrice,
        currency: "usd", // TODO: Make this dynamic based on organizer currency
        stripeCustomerId: user.stripeCustomerId,
      });

      logger.info("Payment intent created successfully", {
        module: "ticket",
        action: "handler:postEventTicketIntentHandler",
        userId: user.id,
        eventId: event.id,
        ticketId: ticket.id,
        paymentIntentId: paymentIntent.id,
        organizerId: event.organizerId,
      });

      // TODO: Lock seats in db

      return c.json(
        {
          message: "Payment intent created successfully",
          payload: {
            clientSecret: paymentIntent.client_secret,
            paymentIntentId: paymentIntent.id,
            totalPrice: totalPrice / 100, // Convert back to dollars
          },
        },
        StatusCodes.HTTP_200_OK,
      );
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
