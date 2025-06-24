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

const editPromoSchema = z.object({
  code: z.string().min(2).optional(),
  discountType: z.enum(["percent", "fixed"]).optional(),
  discountValue: z.number().positive().optional(),
  startTime: z.string().datetime().optional(),
  endTime: z.string().datetime().optional(),
  isActive: z.boolean().optional(),
  maxRedeemAmount: z.number().positive().optional(),
});

export const patchEventPromoHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  customZValidator("param", z.object({ promoId: z.string().uuid() })),
  customZValidator("json", editPromoSchema),
  async (c) => {
    const { promoId } = c.req.valid("param");
    const updates = c.req.valid("json") as Record<string, any>;
    // Convert numeric fields to string if present
    if (updates.discountValue !== undefined) updates.discountValue = String(updates.discountValue);
    if (updates.maxRedeemAmount !== undefined)
      updates.maxRedeemAmount = String(updates.maxRedeemAmount);
    try {
      const updated = await EventPromoService.updatePromo(promoId, updates);
      return c.json({ message: "Promo updated", updated }, StatusCodes.HTTP_200_OK);
    } catch (err: any) {
      if (
        err instanceof Error &&
        err.message.includes("An active promo with this code already exists")
      ) {
        return c.json({ message: err.message }, StatusCodes.HTTP_409_CONFLICT);
      }
      throw err;
    }
  },
);
