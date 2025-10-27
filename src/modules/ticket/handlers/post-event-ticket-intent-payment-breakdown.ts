import factory from "@/lib/factory";
import { customZValidator, enforceAuthMiddleware, getUserMiddleware } from "@/middlewares";
import { postEventTicketIntentPaymentBreakdownSchema } from "@/modules/ticket/ticket.schema";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import logger from "@/lib/logger";
import { EventTicketService } from "@/db/services/event-ticket.service";
import { EventService } from "@/db/services/event.service";
import { EventPromoService } from "@/db/services/event-promo.service";
import { EventPromoDiscountType, TicketTransactionPaymentMethod } from "@/db/schema";

export const postEventTicketIntentPaymentBreakdown = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  customZValidator("json", postEventTicketIntentPaymentBreakdownSchema),
  async (c) => {
    const { tickets, eventSlug, promoCode, paymentMethod } = c.req.valid("json");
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

    // Check if organizer has stripe account for card and tap to pay payments
    if (
      paymentMethod === TicketTransactionPaymentMethod.CARD ||
      paymentMethod === TicketTransactionPaymentMethod.TAP_TO_PAY
    ) {
      if (!event?.organizer?.stripeAccountId || !event?.organizer?.isStripeOnboarded) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({
            message: "Organizer is not onboarded on stripe for card and tap to pay payments",
          }),
        });
      }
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

        // Check if quantity is within purchase limits
        if (
          (ticket.minPurchasePower && ticketItem.quantity < ticket.minPurchasePower) ||
          (ticket.maxPurchasePower && ticketItem.quantity > ticket.maxPurchasePower)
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
        // if (ticket.password) {
        //   if (!ticketItem.password) {
        //     throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
        //       res: c.json({
        //         message: `Password is required for ${ticket.name}`,
        //         errors: {
        //           password: "Password is required",
        //         },
        //       }),
        //     });
        //   }

        //   const isPasswordValid = await compare(ticketItem.password, ticket.password);
        //   if (!isPasswordValid) {
        //     throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
        //       res: c.json({
        //         message: `Invalid password for ${ticket.name}`,
        //         errors: {
        //           password: "Invalid password",
        //         },
        //       }),
        //     });
        //   }
        // }

        // For comp tickets, price is always 0
        // For other payment methods, use ticket price from database
        const resolvedPrice =
          paymentMethod === TicketTransactionPaymentMethod.COMP ? 0 : ticket.price;

        const basePrice = (resolvedPrice || 0) * ticketItem.quantity;
        totalBasePrice += basePrice;

        ticketBreakdown.push({
          ticketId: ticketItem.ticketId,
          quantity: ticketItem.quantity,
          basePrice,
          name: ticket.name,
          price: resolvedPrice,
        });
      }

      // Apply global promo code if provided
      let totalDiscountAmount = 0;
      let discountedBasePrice = totalBasePrice;

      if (promoCode) {
        // First, check if there are any originally paid tickets (price > 0)
        const originallyPaidTickets = ticketBreakdown.filter((ticket) => (ticket.price || 0) > 0);
        const originallyFreeTickets = ticketBreakdown.filter((ticket) => (ticket.price || 0) === 0);

        // If only originally free tickets are selected with promo code
        if (originallyPaidTickets.length === 0 && originallyFreeTickets.length > 0) {
          throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
            res: c.json({
              message: "Promo code not applicable on free tickets.",
            }),
          });
        }

        // Validate promo against all tickets (both originally free and paid)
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

        // Calculate discount amount on the total base price
        if (validatedPromo.discountType === EventPromoDiscountType.PERCENT) {
          totalDiscountAmount = totalBasePrice * (Number(validatedPromo.discountValue) / 100);
        } else {
          totalDiscountAmount = Number(validatedPromo.discountValue);
        }

        // Cap discount at the total base price
        if (totalDiscountAmount > totalBasePrice) {
          totalDiscountAmount = totalBasePrice;
        }

        discountedBasePrice = totalBasePrice - totalDiscountAmount;
      }

      // Calculate paid tickets count (only count tickets that have a price > 0)
      const paidTicketsCount = ticketBreakdown.reduce((acc, ticket) => {
        return acc + ((ticket.price || 0) > 0 ? ticket.quantity : 0);
      }, 0);

      // Calculate fees based on payment method and discounted price
      let platformFee = 0;
      let transactionFee = 0;
      let totalPrice = discountedBasePrice;

      // Check if there are any originally paid tickets (for platform fee calculation)
      const hasPaidTickets = paidTicketsCount > 0;

      // If a promo code fully discounts the payable amount, we should not charge any fees.
      // Note: We only waive fees when discounted via promo (i.e., base price > 0 and promo applied)
      const isFullyDiscountedByPromo =
        !!promoCode && totalBasePrice > 0 && discountedBasePrice === 0;

      if (isFullyDiscountedByPromo) {
        platformFee = 0;
        transactionFee = 0;
        totalPrice = 0;
      } else if (
        paymentMethod === TicketTransactionPaymentMethod.COMP ||
        paymentMethod === TicketTransactionPaymentMethod.CASH
      ) {
        // No platform fees for comp and cash payments
        platformFee = 0;
        transactionFee = 0;
        totalPrice = discountedBasePrice;
      } else if (
        paymentMethod === TicketTransactionPaymentMethod.CARD ||
        paymentMethod === TicketTransactionPaymentMethod.TAP_TO_PAY
      ) {
        // Platform fees for card and tap to pay payments
        if (hasPaidTickets) {
          // Only apply per-ticket fee to paid tickets
          transactionFee = event.organizer.platformFeePerTicket * paidTicketsCount;
          // Platform fee percentage should be calculated on the discounted amount
          const platformFeePercentage = Math.floor(
            discountedBasePrice * (event.organizer.platformFeePercentage / 100),
          );
          platformFee = platformFeePercentage + transactionFee;
        } else {
          // No platform fees for free tickets only
          platformFee = 0;
          transactionFee = 0;
        }
        totalPrice = discountedBasePrice + platformFee;
      } else {
        // Default behavior for online payments (backward compatibility)
        if (hasPaidTickets) {
          // Only apply per-ticket fee to paid tickets
          transactionFee = event.organizer.platformFeePerTicket * paidTicketsCount;
          // Platform fee percentage should be calculated on the discounted amount
          const platformFeePercentage = Math.floor(
            discountedBasePrice * (event.organizer.platformFeePercentage / 100),
          );
          platformFee = platformFeePercentage + transactionFee;
        } else {
          // No platform fees for free tickets only
          platformFee = 0;
          transactionFee = 0;
        }
        totalPrice = discountedBasePrice + platformFee;
      }

      return c.json({
        message: "Payment breakdown calculated successfully",
        payload: {
          basePrice: totalBasePrice,
          totalDiscountAmount,
          discountedBasePrice,
          platformFee,
          transactionFee,
          totalPrice,
          ticketBreakdown,
          promoCode: promoCode || null,
          paymentMethod: paymentMethod || null,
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
          paymentMethod,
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
