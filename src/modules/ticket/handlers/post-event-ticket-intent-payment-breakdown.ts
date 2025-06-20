import factory from "@/lib/factory";
import { customZValidator, enforceAuthMiddleware, getUserMiddleware } from "@/middlewares";
import { postEventTicketIntentPaymentBreakdownSchema } from "@/modules/ticket/ticket.schema";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { EventTicketService } from "@/db/services/event-ticket.service";
import { compare } from "bcrypt";
import { EventService } from "@/db/services/event.service";

export const postEventTicketIntentPaymentBreakdown = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  customZValidator("json", postEventTicketIntentPaymentBreakdownSchema),
  async (c) => {
    const { tickets, eventSlug } = c.req.valid("json");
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

    try {
      // Validate all tickets
      const ticketDetails = await Promise.all(
        tickets.map(async (ticketItem) => {
          const ticket = await EventTicketService.getById(ticketItem.ticketId, {
            eventId: event.id,
          });

          // Check if ticket exists
          if (!ticket) {
            throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
              res: c.json({
                message: `Ticket with id ${ticketItem.ticketId} not found`,
              }),
            });
          }

          const currentQuantity = ticketItem.quantity - ticket.soldQuantity;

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

          // Check if quantity is less than max purchase power and greater than min purchase power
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
            // Check if password is provided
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

            // Check if password is correct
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

      let totalBasePrice = 0;

      ticketDetails.forEach(({ ticket, quantity }) => {
        totalBasePrice += ticket.price * quantity;
      });

      const platformFee = totalBasePrice * 0.09; // 9% platform fee
      const transactionFee = totalBasePrice > 0 ? 89 : 0; // only charge transaction fee if ticket is paid

      const totalPrice = Math.floor(totalBasePrice + platformFee + transactionFee);

      return c.json({
        message: "Payment breakdown calculated successfully",
        payload: {
          basePrice: totalBasePrice,
          platformFee: platformFee + transactionFee,
          totalPrice,
        },
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error processing event ticket intent payment breakdown", {
        module: "event",
        action: "handler:postEventTicketIntentPaymentBreakdown",
        error: err,
        payload: {
          tickets,
          eventSlug,
          userId: user?.id,
        },
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
