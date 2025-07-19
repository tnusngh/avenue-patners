import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares";
import { z } from "zod";
import { EventPromoService } from "@/db/services/event-promo.service";
import StatusCodes from "@/config/status-codes";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";

const verifyPromoSchema = z.object({
  eventId: z.string().uuid(),
  code: z.string().min(1),
  ticketIds: z.array(z.string().uuid()).min(1),
});

export const postVerifyEventPromoHandler = factory.createHandlers(
  customZValidator("json", verifyPromoSchema),
  async (c) => {
    const { eventId, code, ticketIds } = c.req.valid("json");

    try {
      const promo = await EventPromoService.getPromoByCode(eventId, code);
      if (!promo) {
        return c.json(
          {
            message: "Promo code not found for this event",
            payload: {
              valid: false,
            },
          },
          StatusCodes.HTTP_400_BAD_REQUEST,
        );
      }

      if (!promo.isActive) {
        return c.json(
          {
            message: "Promo code is currently inactive",
            payload: {
              valid: false,
            },
          },
          StatusCodes.HTTP_400_BAD_REQUEST,
        );
      }

      const now = new Date();
      if (now < promo.startTime) {
        return c.json(
          {
            message: "Promo code is not yet active",
            payload: {
              valid: false,
            },
          },
          StatusCodes.HTTP_400_BAD_REQUEST,
        );
      }

      if (now > promo.endTime) {
        return c.json(
          {
            message: "Promo code has expired",
            payload: {
              valid: false,
            },
          },
          StatusCodes.HTTP_400_BAD_REQUEST,
        );
      }

      const totalRedeemed = Number(promo.stats?.totalRedeemed || 0);
      const maxRedeemAmount = Number(promo.maxRedeemAmount);

      if (totalRedeemed >= maxRedeemAmount) {
        return c.json(
          {
            message: "Promo code redemption limit has been reached",
            payload: {
              valid: false,
            },
          },
          StatusCodes.HTTP_400_BAD_REQUEST,
        );
      }

      const promoTickets = await EventPromoService.getPromoTicketIds(promo.id);
      const promoTicketIds = new Set(promoTickets.map((pt) => pt.ticketId));

      const invalidTickets = ticketIds.filter((ticketId) => !promoTicketIds.has(ticketId));

      if (invalidTickets.length > 0) {
        return c.json(
          {
            message: "Promo code is not valid for one or more selected tickets",
            payload: {
              valid: false,
              invalidTickets,
            },
          },
          StatusCodes.HTTP_400_BAD_REQUEST,
        );
      }

      return c.json(
        {
          message: "Promo code is valid",
          payload: {
            valid: true,
            promo: {
              id: promo.id,
              code: promo.code,
              discountType: promo.discountType,
              discountValue: Number(promo.discountValue),
              remainingRedemptions: maxRedeemAmount - totalRedeemed,
              validUntil: promo.endTime,
            },
          },
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error verifying event promo", {
        error: err,
        eventId,
        code,
        ticketIds,
        module: "event",
        action: "handler:postVerifyEventPromoHandler",
      });

      if (err instanceof HTTPException) {
        throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
          res: c.json({
            message: "Internal server error",
          }),
        });
      }
    }
  },
);
