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
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import { EventPromoDiscountType } from "@/db/schema";

const bodySchema = z.object({
  code: z.string().min(2),
  discountType: z.nativeEnum(EventPromoDiscountType),
  discountValue: z.number().positive(),
  startTime: z.string().datetime(),
  endTime: z.string().datetime(),
  isActive: z.boolean().optional().default(true),
  maxRedeemAmount: z.number().positive(),
  ticketIds: z.array(z.string().uuid()).min(1),
});

const paramsSchema = z.object({
  eventId: z.string().uuid(),
});

export const postOrganizerEventPromoHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
  enforceOrganizerMiddleware,
  customZValidator("param", paramsSchema),
  customZValidator("json", bodySchema),
  async (c) => {
    const { eventId } = c.req.valid("param");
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
    const organizerId = c.var.user.id;

    try {
      await db.transaction(async (tx) => {
        const existingPromos = await EventPromoService.getActivePromosByCodeAndEvent(
          organizerId,
          eventId,
          code,
          undefined,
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

          if (EventPromoService.hasTicketOverlap(ticketIds, existingTicketIds)) {
            throw new HTTPException(StatusCodes.HTTP_409_CONFLICT, {
              res: c.json({
                message:
                  "An active promo with this code already exists for this event and one or more of these tickets.",
              }),
            });
          }
        }

        // Create the promo within the transaction
        return await EventPromoService.createPromo(
          {
            organizerId,
            eventId,
            code,
            discountType,
            discountValue,
            startTime: new Date(startTime),
            endTime: new Date(endTime),
            isActive,
            maxRedeemAmount,
            ticketIds,
          },
          { tx },
        );
      });

      return c.json({ message: "Promo created" }, StatusCodes.HTTP_201_CREATED);
    } catch (err: any) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error creating event promo", {
        module: "event",
        action: "handler:postEventPromoHandler",
        payload: c.req.valid("json"),
        organizerId,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
