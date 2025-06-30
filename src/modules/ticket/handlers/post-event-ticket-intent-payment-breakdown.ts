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
      let totalBasePrice = 0;
      let totalDiscountAmount = 0;
      const ticketBreakdown = [];
      // --- Per-ticket promo code validation ---
      const promoCodeUsage: Record<string, string[]> = {};
      for (const ticketItem of tickets) {
        if (ticketItem.promoCode) {
          if (!promoCodeUsage[ticketItem.promoCode]) promoCodeUsage[ticketItem.promoCode] = [];
          promoCodeUsage[ticketItem.promoCode].push(ticketItem.ticketId);
        }
      }
      for (const [promoCode, ticketIds] of Object.entries(promoCodeUsage)) {
        const promo = await EventPromoService.getPromoByCode(event.id, promoCode);
        if (!promo) {
          throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
            res: c.json({ message: `Promo code '${promoCode}' is invalid.` }),
          });
        }
        const promoTickets = await EventPromoService.getPromoTicketIds(promo.id);
        const promoTicketIds = promoTickets.map((pt) => pt.ticketId);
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
        // Check if quantity is less than max purchase power and greater than max purchase power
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
        let discountAmount = 0;
        if (ticketItem.promoCode) {
          const promo = await EventPromoService.getPromoByCode(event.id, ticketItem.promoCode);
          if (!promo) {
            throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
              res: c.json({ message: `Invalid promo code for ticket ${ticket.name}` }),
            });
          }
          // Check active, date, maxRedeem, etc.
          const now = new Date();
          if (!promo.isActive)
            throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
              res: c.json({ message: `Promo is not active for ticket ${ticket.name}` }),
            });
          if (now < promo.startTime || now > promo.endTime)
            throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
              res: c.json({ message: `Promo not in valid time window for ticket ${ticket.name}` }),
            });
          if (Number(promo.stats?.timesUsed || 0) >= Number(promo.maxRedeemAmount))
            throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
              res: c.json({ message: `Promo max redeem reached for ticket ${ticket.name}` }),
            });
          // Check if promo applies to this ticketId
          const promoTickets = await EventPromoService.getPromoTicketIds(promo.id);
          const promoTicketIds = promoTickets.map((pt) => pt.ticketId);
          if (!promoTicketIds.includes(ticketItem.ticketId)) {
            throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
              res: c.json({ message: `Promo not valid for ticket ${ticket.name}` }),
            });
          }
          // Calculate discount
          if (promo.discountType === EventPromoDiscountType.PERCENT) {
            discountAmount = basePrice * (Number(promo.discountValue) / 100);
          } else {
            discountAmount = Number(promo.discountValue) * ticketItem.quantity;
          }
          if (discountAmount > basePrice) discountAmount = basePrice;
        }
        totalBasePrice += basePrice;
        totalDiscountAmount += discountAmount;
        ticketBreakdown.push({
          ticketId: ticketItem.ticketId,
          quantity: ticketItem.quantity,
          basePrice,
          discountAmount,
          discountedPrice: basePrice - discountAmount,
          promoCode: ticketItem.promoCode || null,
        });
      }
      const discountedBasePrice = totalBasePrice - totalDiscountAmount;
      const platformFee = discountedBasePrice * 0.09; // 9% platform fee
      const transactionFee = discountedBasePrice > 0 ? 89 : 0;
      const totalPrice = Math.floor(discountedBasePrice + platformFee + transactionFee);
      return c.json({
        message: "Payment breakdown calculated successfully",
        payload: {
          basePrice: totalBasePrice,
          totalDiscountAmount,
          discountedBasePrice,
          platformFee: platformFee + transactionFee,
          totalPrice,
          ticketBreakdown,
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
