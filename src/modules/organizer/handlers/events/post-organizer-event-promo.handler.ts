import factory from "@/lib/factory";
import { customZValidator } from "@/middlewares";
import { z } from "zod";
import { EventPromoService } from "@/db/services/event-promo.service";
import { EventTicketService } from "@/db/services/event-ticket.service";
import StatusCodes from "@/config/status-codes";
import { db } from "@/db/connection";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import { EventPromoDiscountType } from "@/db/schema";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";
import { formatCurrency } from "@/lib/helpers";

const bodySchema = z.object({
  code: z
    .string({ required_error: "Please provide a promo code" })
    .min(2, "Promo code must be at least 2 characters long"),
  discountType: z.nativeEnum(EventPromoDiscountType, {
    message: "Please provide a valid discount type",
  }),
  discountValue: z
    .number({ required_error: "Please provide a discount value" })
    .positive("Discount value must be positive"),
  startTime: z
    .string({ required_error: "Please provide a start time" })
    .datetime({ message: "Please provide a valid start time" }),
  endTime: z
    .string({ required_error: "Please provide an end time" })
    .datetime({ message: "Please provide a valid end time" }),
  isActive: z
    .boolean({ required_error: "Please provide a valid isActive value" })
    .optional()
    .default(true),
  maxRedeemAmount: z
    .number({ required_error: "Please provide a max redeem amount" })
    .positive("Max redeem amount must be positive"),
  ticketIds: z
    .array(
      z.string({ required_error: "Please provide a valid ticket ID" }).uuid("Invalid ticket ID"),
    )
    .min(1),
});

const paramsSchema = z.object({
  organizerId: z.string().uuid(),
  eventId: z.string().uuid(),
});

export const postOrganizerEventPromoHandler = factory.createHandlers(
  PermissionGuards.events.promos.create(),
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
    const { organizerId } = c.req.valid("param");

    try {
      await db.transaction(async (tx) => {
        // Validate discount value based on type
        if (discountType === EventPromoDiscountType.FIXED) {
          const maxTicketPrice = await EventTicketService.getMaxTicketPrice(ticketIds);

          if (discountValue > maxTicketPrice) {
            throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
              res: c.json({
                message: `Fixed discount value (${formatCurrency(discountValue / 100)}) cannot exceed the maximum ticket price (${formatCurrency(maxTicketPrice / 100)}) for the selected tickets.`,
              }),
            });
          }
        } else if (discountType === EventPromoDiscountType.PERCENT) {
          if (discountValue > 100) {
            throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
              res: c.json({
                message: `Percentage discount value (${discountValue}%) cannot exceed 100% for the selected tickets.`,
              }),
            });
          }
        }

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
