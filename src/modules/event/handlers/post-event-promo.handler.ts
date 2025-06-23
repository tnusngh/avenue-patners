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

const createPromoSchema = z.object({
  eventId: z.string().uuid(),
  code: z.string().min(2),
  discountType: z.enum(["percent", "fixed"]),
  discountValue: z.number().positive(),
  startTime: z.string().datetime(),
  endTime: z.string().datetime(),
  isActive: z.boolean().optional().default(true),
  maxRedeemAmount: z.number().positive(),
  ticketIds: z.array(z.string().uuid()).min(1),
});

export const postEventPromoHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  customZValidator("json", createPromoSchema),
  async (c) => {
    const {
      eventId,
      code,
      discountType,
      discountValue,
      startTime,
      endTime,
      isActive,
      maxRedeemAmount,
      ticketIds,
    } = c.req.valid("json");
    const organizerId = c.var.user.id;

    const promo = await EventPromoService.createPromo(
      {
        organizerId,
        eventId,
        code,
        discountType,
        discountValue: String(discountValue),
        startTime: new Date(startTime),
        endTime: new Date(endTime),
        isActive,
        maxRedeemAmount: String(maxRedeemAmount),
      },
      ticketIds,
    );

    return c.json({ message: "Promo created", promo }, StatusCodes.HTTP_201_CREATED);
  },
);
