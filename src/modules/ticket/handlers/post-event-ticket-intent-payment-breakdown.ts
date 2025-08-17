import factory from "@/lib/factory";
import { customZValidator, enforceAuthMiddleware, getUserMiddleware } from "@/middlewares";
import { postEventTicketIntentPaymentBreakdownSchema } from "@/modules/ticket/ticket.schema";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { EventTicketService } from "@/db/services/event-ticket.service";
import { compare } from "bcrypt";
import { EventService } from "@/db/services/event.service";
import { EventPromoService } from "@/db/services/event-promo.service";
import { EventPromoDiscountType } from "@/db/schema";

export const postEventTicketIntentPaymentBreakdown = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  customZValidator("json", postEventTicketIntentPaymentBreakdownSchema),
  async (c) => {
    const { tickets, eventSlug, promoCode } = c.req.valid("json");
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
    // if (new Date() > event.endDate) {
    //   throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
    //     res: c.json({
    //       message: "You can't book ticket after it's over",
    //     }),
    //   });
    // }

    try {
      let totalBasePrice = 0;
      const ticketBreakdown = [];

      // First, calculate base price and validate all tickets
      for (const ticketItem of tickets) {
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

        // Check if quantity is within purchase limits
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

        const basePrice = ticket.price * ticketItem.quantity;
        totalBasePrice += basePrice;

        ticketBreakdown.push({
          ticketId: ticketItem.ticketId,
          quantity: ticketItem.quantity,
          basePrice,
          name: ticket.name,
          price: ticket.price,
        });
      }

      // Apply global promo code if provided
      let totalDiscountAmount = 0;
      let discountedBasePrice = totalBasePrice;

      if (promoCode) {
        const ticketIds = tickets.map((t) => t.ticketId);
        const promoValidation = await EventPromoService.verifyPromoCode(
          event.id,
          promoCode,
          ticketIds,
        );

        if (!promoValidation.valid) {
          throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
            res: c.json({
              message: promoValidation.reason,
            }),
          });
        }

        const validatedPromo = promoValidation.promo!;

        // Calculate discount amount
        if (validatedPromo.discountType === EventPromoDiscountType.PERCENT) {
          totalDiscountAmount = totalBasePrice * (Number(validatedPromo.discountValue) / 100);
        } else {
          totalDiscountAmount = Number(validatedPromo.discountValue);
        }

        // Cap discount at base price
        if (totalDiscountAmount > totalBasePrice) {
          totalDiscountAmount = totalBasePrice;
        }

        discountedBasePrice = totalBasePrice - totalDiscountAmount;
      }

      // Calculate fees based on discounted price
      const transactionFee = discountedBasePrice > 0 ? 89 : 0;
      const platformFee = Math.floor(discountedBasePrice * 0.09) + transactionFee;
      const totalPrice = discountedBasePrice + platformFee;

      return c.json({
        message: "Payment breakdown calculated successfully",
        payload: {
          basePrice: totalBasePrice,
          totalDiscountAmount,
          discountedBasePrice,
          platformFee,
          totalPrice,
          ticketBreakdown,
          promoCode: promoCode || null,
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
