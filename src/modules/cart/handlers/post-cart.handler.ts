import { HTTPException } from "hono/http-exception";
import factory from "../../../lib/factory";
import logger from "../../../lib/logger";
import { customZValidator, enforceAuthMiddleware } from "@/middlewares";
import { z } from "zod";
import StatusCodes from "../../../config/status-codes";
import { EventService } from "../../../db/services/event.service";
import { OrganizerService } from "../../../db/services/organizer.service";
import { EventTicketService } from "../../../db/services/event-ticket.service";
import { compare } from "bcrypt";
import { EventTicketCartService } from "../../../db/services/event-ticket-cart.service";

export const ticketItemSchema = z.object({
  ticketId: z.string().uuid(),
  quantity: z.number().int().positive(),
  password: z.string().optional(),
});

const postCartSchema = z.object({
  tickets: z.array(ticketItemSchema).min(1, { message: "At least one ticket is required" }),
  eventSlug: z.string({ required_error: "Event slug is required" }),
});

export const postCartHandler = factory.createHandlers(
  enforceAuthMiddleware,
  customZValidator("json", postCartSchema),
  async (c) => {
    const { tickets, eventSlug } = c.req.valid("json");
    const user = c.var.user;

    try {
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
      // if (new Date() > event.endDate) {
      //   throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
      //     res: c.json({
      //       message: "You can't book ticket after it's over",
      //     }),
      //   });
      // }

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

      // Calculate total price
      let totalPrice = 0;
      ticketDetails.forEach(({ ticket, quantity }) => {
        totalPrice += ticket.price * quantity;
      });

      // Create a cart
      const cart = await EventTicketCartService.create({
        customerId: user.id,
        eventId: event.id,
        organizerId: event.organizerId,
        totalAmount: totalPrice,
        currency: organizer.currency, // Use organizer's currency
        tickets: ticketDetails.map(({ ticket, quantity }) => ({
          ticketId: ticket.id,
          quantity: quantity,
          price: ticket.price,
          name: ticket.name,
        })),
      });

      return c.json(
        {
          message: "Cart created successfully",
          payload: {
            cartId: cart.id,
            price: cart.totalAmount,
          },
        },
        StatusCodes.HTTP_201_CREATED,
      );
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error creating cart", {
        module: "cart",
        action: "handler:postCartHandler",
        error: err,
        payload: {
          tickets,
          eventSlug,
        },
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal server error" }),
      });
    }
  },
);
