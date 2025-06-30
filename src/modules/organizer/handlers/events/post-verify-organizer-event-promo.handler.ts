import factory from "@/lib/factory";
import {
  customZValidator,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  getUserMiddleware,
} from "@/middlewares";
import { z } from "zod";
import { EventPromoService } from "@/db/services/event-promo.service";
import StatusCodes from "@/config/status-codes";
import { enforceSameOrganizer } from "@/middlewares/enforce-same-organizer.middleware";

const verifyPromoSchema = z.object({
  eventId: z.string().uuid(),
  code: z.string().min(1),
  ticketIds: z.array(z.string().uuid()).min(1),
});

const paramsSchema = z.object({
  organizerId: z
    .string({ required_error: "Please provide a valid organizer ID" })
    .uuid("Invalid organizer ID"),
});

export const postVerifyOrganizerEventPromoHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  customZValidator("param", paramsSchema),
  enforceSameOrganizer("params", "organizerId"),
  customZValidator("json", verifyPromoSchema),
  async (c) => {
    const { organizerId } = c.req.valid("param");
    const { eventId, code, ticketIds } = c.req.valid("json");

    try {
      // 1. Find promo by code and event
      const promo = await EventPromoService.getPromoByCode(eventId, code);
      if (!promo) {
        return c.json(
          {
            valid: false,
            reason: "Promo code not found for this event",
          },
          StatusCodes.HTTP_404_NOT_FOUND,
        );
      }

      // 2. Verify that the promo belongs to the organizer
      if (promo.organizerId !== organizerId) {
        return c.json(
          {
            valid: false,
            reason: "Promo code not found for this event",
          },
          StatusCodes.HTTP_404_NOT_FOUND,
        );
      }

      // 3. Check if promo is active
      if (!promo.isActive) {
        return c.json(
          {
            valid: false,
            reason: "Promo code is currently inactive",
          },
          StatusCodes.HTTP_400_BAD_REQUEST,
        );
      }

      // 4. Check if promo is within valid time window
      const now = new Date();
      if (now < promo.startTime) {
        return c.json(
          {
            valid: false,
            reason: "Promo code is not yet active",
          },
          StatusCodes.HTTP_400_BAD_REQUEST,
        );
      }

      if (now > promo.endTime) {
        return c.json(
          {
            valid: false,
            reason: "Promo code has expired",
          },
          StatusCodes.HTTP_400_BAD_REQUEST,
        );
      }

      // 5. Check if promo has reached maximum redemption limit
      const totalRedeemed = Number(promo.stats?.totalRedeemed || 0);
      const maxRedeemAmount = Number(promo.maxRedeemAmount);

      if (totalRedeemed >= maxRedeemAmount) {
        return c.json(
          {
            valid: false,
            reason: "Promo code redemption limit has been reached",
          },
          StatusCodes.HTTP_400_BAD_REQUEST,
        );
      }

      // 6. Check if promo applies to the provided ticket IDs
      const promoTickets = await EventPromoService.getPromoTicketIds(promo.id);
      const promoTicketIds = new Set(promoTickets.map((pt) => pt.ticketId));

      const invalidTickets = ticketIds.filter((ticketId) => !promoTicketIds.has(ticketId));

      if (invalidTickets.length > 0) {
        return c.json(
          {
            valid: false,
            reason: "Promo code is not valid for one or more selected tickets",
            invalidTickets,
          },
          StatusCodes.HTTP_400_BAD_REQUEST,
        );
      }

      // 7. Return success with promo details
      return c.json(
        {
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
        StatusCodes.HTTP_200_OK,
      );
    } catch (error) {
      return c.json(
        {
          valid: false,
          reason: "An error occurred while verifying the promo code",
        },
        StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR,
      );
    }
  },
);
