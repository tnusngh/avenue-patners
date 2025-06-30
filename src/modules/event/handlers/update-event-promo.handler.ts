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
import { db } from "@/db/connection";

const editPromoSchema = z.object({
  code: z.string().min(2).optional(),
  discountType: z.enum(["percent", "fixed"]).optional(),
  discountValue: z.number().positive().optional(),
  startTime: z.string().datetime().optional(),
  endTime: z.string().datetime().optional(),
  isActive: z.boolean().optional(),
  maxRedeemAmount: z.number().positive().optional(),
  ticketIds: z.array(z.string().uuid()).optional(), // Add support for updating ticket associations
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

    try {
      // Use database transaction similar to webhook pattern
      const updated = await db.transaction(async (tx) => {
        // Get current promo to check values
        const currentPromo = await EventPromoService.getPromoById(promoId, { tx });
        if (!currentPromo) {
          throw new Error("Promo not found");
        }

        // Determine final values after update
        const newCode = updates.code ?? currentPromo.code;
        const newEventId = updates.eventId ?? currentPromo.eventId;
        const newIsActive = updates.isActive ?? currentPromo.isActive;

        // Get ticket IDs to check (either provided or existing)
        const checkTicketIds =
          updates.ticketIds ??
          (await EventPromoService.getPromoTicketIds(promoId)).map((pt: any) => pt.ticketId);

        // Check for overlapping promos if this promo will be active
        if (newIsActive) {
          const existingPromos = await EventPromoService.getActivePromosByCodeAndEvent(
            currentPromo.organizerId,
            newEventId,
            newCode,
            promoId, // Exclude current promo from check
            { tx },
          );

          if (existingPromos.length > 0) {
            const existingPromoIds = existingPromos.map((p: any) => p.id);
            const existingPromoTickets = await EventPromoService.getTicketIdsForPromos(
              existingPromoIds,
              { tx },
            );
            const existingTicketIds = new Set<string>(
              existingPromoTickets.map((pt: any) => pt.ticketId as string),
            );

            if (EventPromoService.hasTicketOverlap(checkTicketIds, existingTicketIds)) {
              throw new Error(
                "An active promo with this code already exists for this event and one or more of these tickets.",
              );
            }
          }
        }

        // Convert numeric fields to appropriate types
        const finalUpdates = { ...updates };
        if (updates.discountValue !== undefined) finalUpdates.discountValue = updates.discountValue;
        if (updates.maxRedeemAmount !== undefined)
          finalUpdates.maxRedeemAmount = updates.maxRedeemAmount;

        // Update the promo
        return await EventPromoService.updatePromo(promoId, finalUpdates, { tx });
      });

      return c.json({ message: "Promo updated", updated }, StatusCodes.HTTP_200_OK);
    } catch (err: any) {
      if (
        err instanceof Error &&
        (err.message.includes("An active promo with this code already exists") ||
          err.message.includes("Promo not found"))
      ) {
        return c.json({ message: err.message }, StatusCodes.HTTP_409_CONFLICT);
      }
      throw err;
    }
  },
);
