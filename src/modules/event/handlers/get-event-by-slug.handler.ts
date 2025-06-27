import factory from "@/lib/factory";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { EventService } from "@/db/services/event.service";
import { type EventTicket } from "@/db/schema";

/**
 * @description Get an event by slug
 * @param c - The context object
 * @returns The event
 */
export const getEventBySlugHandler = factory.createHandlers(
  zValidator("param", z.object({ slug: z.string() })),
  async (c) => {
    try {
      const slug = c.req.valid("param").slug;
      if (!slug) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          message: "Slug is required",
        });
      }

      const event = await EventService.getBySlug(slug, {
        withOrganizer: true,
        serialize: true,
        withTickets: true,
        withLineUps: true,
      });

      if (!event) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({ message: "Event not found" }),
        });
      }

      // Calculate ticket prices
      const calculatedTickets = event?.tickets.map((ticket: EventTicket) => {
        const platformFee = ticket.price * 0.09; // TODO: This will be variable based on organizer settings
        const totalPrice = ticket.price + platformFee;
        return {
          ...ticket,
          price: totalPrice,
        };
      });

      return c.json(
        {
          message: "Event fetched successfully",
          payload: {
            ...event,
            tickets: calculatedTickets,
          },
        },
        StatusCodes.HTTP_200_OK,
      );
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }
      logger.error("Error fetching event by slug in getEventBySlugHandler", {
        module: "event",
        action: "handler:getEventBySlugHandler",
        error: err,
      });
      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal Server Error" }),
      });
    }
  },
);
