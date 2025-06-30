import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares";
import { z } from "zod";
import { EventPromoService } from "@/db/services/event-promo.service";
import StatusCodes from "@/config/status-codes";

const verifyPromoSchema = z.object({
  eventId: z.string().uuid(),
  code: z.string(),
  ticketIds: z.array(z.string().uuid()).min(1),
  currentTime: z.string().datetime(),
  amount: z.number().positive(),
});

export const postVerifyEventPromoHandler = factory.createHandlers(
  customZValidator("json", verifyPromoSchema),
  async (c) => {
    const { eventId, code, ticketIds, currentTime, amount } = c.req.valid("json");
    // 1. Find promo by code and event
    const promo = await EventPromoService.getPromoByCode(eventId, code);
    if (!promo) {
      return c.json({ valid: false, reason: "Promo not found" }, StatusCodes.HTTP_404_NOT_FOUND);
    }
    // 2. Check active, date, maxRedeem, etc.
    const now = new Date(currentTime);
    if (!promo.isActive) return c.json({ valid: false, reason: "Promo is not active" }, 400);
    if (now < promo.startTime || now > promo.endTime)
      return c.json({ valid: false, reason: "Promo not in valid time window" }, 400);
    if (Number(promo.stats?.totalRedeemed || 0) >= Number(promo.maxRedeemAmount))
      return c.json({ valid: false, reason: "Promo max redeem reached" }, 400);

    // 3. Check if promo applies to all ticketIds
    const promoTickets = await EventPromoService.getPromoTicketIds(promo.id);
    const promoTicketIds = promoTickets.map((pt: { ticketId: string }) => pt.ticketId);
    const allTicketsValid = ticketIds.every((id) => promoTicketIds.includes(id));
    if (!allTicketsValid)
      return c.json({ valid: false, reason: "Promo not valid for selected tickets" }, 400);

    // 4. Calculate discount
    let discountAmount = 0;
    if (promo.discountType === "percent") {
      discountAmount = amount * (Number(promo.discountValue) / 100);
    } else {
      discountAmount = Number(promo.discountValue);
    }
    // Cap discount to amount
    if (discountAmount > amount) discountAmount = amount;

    return c.json({ valid: true, discountAmount }, StatusCodes.HTTP_200_OK);
  },
);
