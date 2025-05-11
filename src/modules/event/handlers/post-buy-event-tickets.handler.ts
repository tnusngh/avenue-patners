import factory from "@/lib/factory";
import { authMiddleware, customZValidator } from "@/middlewares";
import { z } from "zod";
import { postBuyEventTicketsSchema } from "../event.schema";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { EventService } from "@/db/services/event.service";

export const postBuyEventTicketsHandler = factory.createHandlers(
  authMiddleware,
  customZValidator(
    "param",
    z.object({
      eventSlug: z.string().min(1, "Invalid event slug"),
      ticketId: z.string().uuid("Invalid ticket id"),
    }),
  ),
  customZValidator("json", postBuyEventTicketsSchema),
  async (c) => {
    try {
      /**
       * 1. Get event and ticket details from db
       * 2. Check if event is active
       * 3. Check if current time is between start and end date of the ticket
       * 4. If password is required, check if password is correct
       * 5. Check if ticket is available
       * 6. Validate if min purchase power is met
       * 7. Validate if max purchase power is met
       * 8. Create a payment intent on stripe
       * 9. Store that payment intent in our db
       * 10. Return client secret
       */
      const { eventSlug, ticketId } = c.req.valid("param");

      const event = await EventService.getBySlug(eventSlug);

      if (!event) {
        throw new HTTPException(StatusCodes.HTTP_404_NOT_FOUND, {
          res: c.json({
            message: "Event not found",
          }),
        });
      }
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error buying event tickets", {
        module: "event",
        action: "handler:postBuyEventTicketsHandler",
        error: err,
        userId: c.var.user.id,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
