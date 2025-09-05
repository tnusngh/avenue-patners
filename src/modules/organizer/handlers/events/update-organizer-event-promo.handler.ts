import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares";
import { z } from "zod";
import { EventPromoService } from "@/db/services/event-promo.service";
import { EventTicketService } from "@/db/services/event-ticket.service";
import StatusCodes from "@/config/status-codes";
import { db } from "@/db/connection";
import { EventPromoDiscountType } from "@/db/schema";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";
import { formatCurrency } from "@/lib/helpers";

const editPromoSchema = z.object({
  code: z.string().min(2).optional(),
  discountType: z.nativeEnum(EventPromoDiscountType).optional(),
  discountValue: z.number().positive().optional(),
  startTime: z.string().datetime().optional(),
  endTime: z.string().datetime().optional(),
  isActive: z.boolean().optional(),
  maxRedeemAmount: z.number().positive().optional(),
  ticketIds: z.array(z.string().uuid()).optional(),
});

const paramsSchema = z.object({
  organizerId: z
    .string({ required_error: "Please provide a valid organizer ID" })
    .uuid("Invalid organizer ID"),
  promoId: z.string({ required_error: "Please provide a valid promo ID" }).uuid("Invalid promo ID"),
  eventId: z.string({ required_error: "Please provide a valid event ID" }).uuid("Invalid event ID"),
});

export const updateOrganizerEventPromo = factory.createHandlers(
  PermissionGuards.events.promos.update(),
  customZValidator("param", paramsSchema),
  customZValidator("json", editPromoSchema),
  async (c) => {
    const { promoId, eventId, organizerId } = c.req.valid("param");
    const {
      code,
      discountType,
      discountValue,
      startTime,
      endTime,
      isActive,
      maxRedeemAmount,
      ticketIds,
    } = c.req.valid("json");

    try {
      await db.transaction(async (tx) => {
        // Get current promo to check values
        const currentPromo = await EventPromoService.getPromoById(promoId, { tx });
        if (!currentPromo) {
          throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
            res: c.json({ message: "Promo not found" }),
          });
        }

        const newCode = code ?? currentPromo.code;
        const newIsActive = isActive ?? currentPromo.isActive;
        const newDiscountType = discountType ?? currentPromo.discountType;
        const newDiscountValue = discountValue ?? currentPromo.discountValue;

        // Get ticket IDs to check (either provided or existing)
        const checkTicketIds =
          ticketIds ??
          (await EventPromoService.getPromoTicketIds(promoId)).map((pt) => pt.ticketId);

        // Validate discount value based on type
        if (newDiscountType === EventPromoDiscountType.FIXED) {
          const maxTicketPrice = await EventTicketService.getMaxTicketPrice(checkTicketIds);

          if (newDiscountValue > maxTicketPrice) {
            throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
              res: c.json({
                message: `Fixed discount value (${formatCurrency(newDiscountValue / 100)}) cannot exceed the maximum ticket price (${formatCurrency(maxTicketPrice / 100)}) for the selected tickets.`,
              }),
            });
          }
        } else if (newDiscountType === EventPromoDiscountType.PERCENT) {
          if (newDiscountValue > 100) {
            throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
              res: c.json({
                message: `Percentage discount value (${newDiscountValue}%) cannot exceed 100%.`,
              }),
            });
          }
        }

        // Check for overlapping promos if this promo will be active
        if (newIsActive) {
          const existingPromos = await EventPromoService.getActivePromosByCodeAndEvent(
            organizerId,
            eventId,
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
              throw new HTTPException(StatusCodes.HTTP_409_CONFLICT, {
                res: c.json({
                  message:
                    "An active promo with this code already exists for this event and one or more of these tickets.",
                }),
              });
            }
          }
        }

        // Update the promo
        return await EventPromoService.updatePromo(
          promoId,
          {
            code,
            discountType,
            discountValue,
            startTime: startTime ? new Date(startTime) : undefined,
            endTime: endTime ? new Date(endTime) : undefined,
            isActive,
            maxRedeemAmount,
            ticketIds,
          },
          { tx },
        );
      });

      return c.json({ message: "Promo updated" }, StatusCodes.HTTP_200_OK);
    } catch (err: any) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error updating event promo", {
        module: "event",
        action: "handler:updateOrganizerEventPromo",
        payload: c.req.valid("json"),
        promoId,
        eventId,
        organizerId,
        error: err,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
